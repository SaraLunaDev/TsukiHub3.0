import React, { useEffect, useState } from "react";
import { useAuth } from "../../../hooks/useAuth";
import { apiFetch, clearApiCache } from "../../../hooks/useApi";
import LoadingScreen from "../../common/LoadingScreen/LoadingScreen";
import "./Examen.css";

function Examen() {
	const { token, isAuthenticated, authLoading } = useAuth();

	const [datos, setDatos] = useState(null);
	const [cargando, setCargando] = useState(true);
	const [error, setError] = useState(null);
	const [respuestas, setRespuestas] = useState({});
	const [guardando, setGuardando] = useState(false);
	const [enviando, setEnviando] = useState(false);
	const [popupAbierto, setPopupAbierto] = useState(false);
	const [avisEntrega, setAvisoEntrega] = useState("");

	useEffect(() => {
		if (!isAuthenticated || !token) return;

		let cancelado = false;

		const cargar = async () => {
			try {
				clearApiCache("/api/examenes");

				const res = await apiFetch("/api/examenes/activo", {
					headers: { "X-User-Token": token },
				});

				if (res.status === 404) {
					if (!cancelado) setDatos(null);
					return;
				}

				if (!res.ok) {
					const cuerpo = await res.json().catch(() => ({}));
					throw new Error(cuerpo.detail || `HTTP ${res.status}`);
				}

				const json = await res.json();
				if (cancelado) return;

				const guardadas =
					json.entrega?.respuestas ?? json.borrador?.respuestas ?? [];
				setRespuestas(
					Object.fromEntries(
						guardadas.map((r) => [r.pregunta_id, r.valor]),
					),
				);

				setDatos(json);
			} catch (err) {
				if (!cancelado) setError(err.message);
			} finally {
				if (!cancelado) setCargando(false);
			}
		};

		cargar();

		return () => {
			cancelado = true;
		};
	}, [isAuthenticated, token]);

	const responder = (preguntaId, valor) => {
		setRespuestas((prev) => ({ ...prev, [preguntaId]: valor }));
	};

	const guardarBorrador = async () => {
		setGuardando(true);

		const lista = Object.entries(respuestas)
			.filter(([, valor]) => valor !== "")
			.map(([id, valor]) => ({
				pregunta_id: Number(id),
				valor,
			}));

		try {
			const res = await apiFetch("/api/examenes/borrador", {
				method: "PUT",
				headers: {
					"Content-Type": "application/json",
					"X-User-Token": token,
				},
				body: JSON.stringify({
					examen_id: datos.examen.id,
					respuestas: lista,
				}),
			});

			if (!res.ok) {
				const cuerpo = await res.json().catch(() => ({}));
				throw new Error(cuerpo.detail || `HTTP ${res.status}`);
			}
		} catch (err) {
			setAvisoEntrega(`Error: ${err.message}`);
		} finally {
			setGuardando(false);
		}
	};

	const entregarExamen = async () => {
		setEnviando(true);
		setAvisoEntrega("");

		const lista = Object.entries(respuestas)
			.filter(([, valor]) => valor.trim() !== "")
			.map(([id, valor]) => ({
				pregunta_id: Number(id),
				valor,
			}));

		try {
			const res = await apiFetch("/api/examenes/enviar", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"X-User-Token": token,
				},
				body: JSON.stringify({
					examen_id: datos.examen.id,
					respuestas: lista,
				}),
			});

			const cuerpo = await res.json().catch(() => ({}));
			if (!res.ok) {
				throw new Error(cuerpo.detail || `HTTP ${res.status}`);
			}

			setPopupAbierto(false);
			setDatos((prev) => ({
				...prev,
				entrega: { id: cuerpo.id, respuestas: lista, nota: null },
				borrador: null,
			}));
			setAvisoEntrega(cuerpo.mensaje || "Examen entregado");
		} catch (err) {
			setPopupAbierto(false);
			setAvisoEntrega(`Error: ${err.message}`);
		} finally {
			setEnviando(false);
		}
	};

	const yaEntregado = datos?.entrega != null;
	const todasRespondidas =
		datos?.examen?.preguntas?.every(
			(p) => (respuestas[p.id] ?? "").trim() !== "",
		) ?? false;
	const mostrarExamen =
		datos?.examen && (datos.estado === "abierto" || yaEntregado);

	if (authLoading) {
		return <div className="main-container">Cargando...</div>;
	}

	if (!isAuthenticated) {
		return (
			<div className="main-container">
				<div className="top-section">
					<p>
						Necesitas iniciar sesion con Twitch para poder hacer el
						examen.
					</p>
				</div>
			</div>
		);
	}

	return (
		<div className="main-container">
			<LoadingScreen visible={cargando} error={error} />
			{!cargando && !error && !datos && <p>¿Que miras?</p>}

			{datos?.examen && (
				<div className="top-section">
					<h2>{datos.examen.titulo}</h2>
					<div className="top-section-h2-down">
						<span>{datos.examen.descripcion}</span>
					</div>
				</div>
			)}

			{datos && (
				<div className="inset-section">
					{datos.estado === "proximo" && (
						<p>Aun no es el examen, ponte a estudiar.</p>
					)}

					{datos.estado === "cerrado" && !yaEntregado && (
						<p>El examen ya se termino, haberte dao prisa</p>
					)}

					{datos.estado === "cerrado" && yaEntregado && (
						<p>
							El examen ya se termino. Estas son tus respuestas.
						</p>
					)}

					{mostrarExamen && (
						<div className="examen-preguntas">
							{datos.examen.preguntas
								.filter((p) => p.tipo === "test")
								.map((p) => (
									<div className="examen-pregunta" key={p.id}>
										<p className="examen-enunciado">
											{p.orden}. {p.enunciado}
										</p>

										{p.imagen && (
											<img
												className="examen-imagen"
												src={p.imagen}
												alt={`Imagen de la pregunta ${p.orden}`}
											></img>
										)}

										<div className="examen-opciones">
											{p.opciones.map((op, i) => (
												<label
													className="examen-opcion"
													key={i}
												>
													<input
														type="radio"
														name={"p" + p.id}
														value={String(i)}
														checked={
															respuestas[p.id] ===
															String(i)
														}
														onChange={() =>
															responder(
																p.id,
																String(i),
															)
														}
														disabled={yaEntregado}
													></input>
													{p.opciones_imagenes ? (
														<img
															src={op}
															alt={`Opcion ${i + 1}`}
														/>
													) : (
														<span>{op}</span>
													)}
												</label>
											))}
										</div>
									</div>
								))}

							{datos.examen.preguntas
								.filter((p) => p.tipo === "dev")
								.map((p) => (
									<div className="examen-pregunta" key={p.id}>
										<p className="examen-enunciado">
											{p.orden}. {p.enunciado}
										</p>

										{p.imagen && (
											<img
												className="examen-imagen"
												src={p.imagen}
												alt={`Imagen de la pregunta ${p.orden}`}
											></img>
										)}

										<textarea
											className="examen-textarea"
											maxLength={p.max_caracteres}
											rows={6}
											placeholder="Escribe aqui tu respuesta"
											value={respuestas[p.id] || ""}
											onChange={(e) =>
												responder(p.id, e.target.value)
											}
											disabled={yaEntregado}
										/>

										<p className="examen-limite">
											{(respuestas[p.id] || "").length} /{" "}
											{p.max_caracteres}
										</p>
									</div>
								))}
						</div>
					)}

					{mostrarExamen && (
						<div className="form-actions examen-acciones">
							{yaEntregado ? (
								<p className="examen-aviso">
									{datos.entrega.nota === null
										? "Aun sin corregir"
										: `Nota: ${datos.entrega.nota}`}
								</p>
							) : (
								<>
									{avisEntrega && (
										<p className="examen-aviso">
											{avisEntrega}
										</p>
									)}
									<button
										type="button"
										className="btn-cancel"
										onClick={guardarBorrador}
										disabled={guardando || enviando}
									>
										Guardar
									</button>
									<button
										type="button"
										className="btn-save"
										onClick={() => setPopupAbierto(true)}
										disabled={
											!todasRespondidas ||
											guardando ||
											enviando
										}
									>
										Entregar
									</button>
								</>
							)}
						</div>
					)}

					{popupAbierto && (
						<div className="examen-popup-overlay">
							<div className="examen-popup">
								<p>
									¿Estas seguro? Una vez entregado el examen,
									no podras modificarlo.
								</p>
								<div className="examen-popup-botones">
									<button
										type="button"
										className="btn-cancel"
										onClick={() => setPopupAbierto(false)}
										disabled={enviando}
									>
										Cancelar
									</button>
									<button
										type="button"
										className="btn-save"
										onClick={entregarExamen}
										disabled={enviando}
									>
										Entregar
									</button>
								</div>
							</div>
						</div>
					)}
				</div>
			)}
		</div>
	);
}

export default Examen;
