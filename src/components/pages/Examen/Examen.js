import React, { useEffect, useState } from "react";
import { useAuth } from "../../../hooks/useAuth";
import { apiFetch, clearApiCache } from "../../../hooks/useApi";
import LoadingScreen from "../../common/LoadingScreen/LoadingScreen";
import "./Examen.css";

// TODO: Crear Examenes desde la Web

function Examen() {
	const { token, isAuthenticated, isAdmin, authLoading } = useAuth();

	const [datos, setDatos] = useState(null);
	const [cargando, setCargando] = useState(true);
	const [error, setError] = useState(null);
	const [respuestas, setRespuestas] = useState({});
	const [guardando, setGuardando] = useState(false);
	const [enviando, setEnviando] = useState(false);
	const [popupAbierto, setPopupAbierto] = useState(false);
	const [avisEntrega, setAvisoEntrega] = useState("");
	const [entregas, setEntregas] = useState([]);
	const [entregaAdmin, setEntregaAdmin] = useState(null);
	const [puntuaciones, setPuntuaciones] = useState({});
	const [corrigiendo, setCorrigiendo] = useState(false);
	const [avisoCorreccion, setAvisoCorreccion] = useState("");
	const [anotacion, setAnotacion] = useState("");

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

				if (isAdmin && json.examen?.id) {
					const resEntregas = await apiFetch(
						`/api/examenes/${json.examen.id}/entregas`,
						{ headers: { "X-User-Token": token } },
					);
					if (resEntregas.ok && !cancelado) {
						setEntregas(await resEntregas.json());
					}
				}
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
	}, [isAuthenticated, token, isAdmin]);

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

	const guardarCorreccion = async () => {
		setCorrigiendo(true);
		setAvisoCorreccion("");

		const lista = Object.entries(puntuaciones).map(([id, valor]) => ({
			pregunta_id: Number(id),
			puntuacion: Number(valor),
		}));

		try {
			const res = await apiFetch(
				`/api/examenes/entregas/${entregaAdmin.id}`,
				{
					method: "PUT",
					headers: {
						"Content-Type": "application/json",
						"X-User-Token": token,
					},
					body: JSON.stringify({ puntuaciones: lista, anotacion }),
				},
			);

			const cuerpo = await res.json().catch(() => ({}));
			if (!res.ok) {
				throw new Error(cuerpo.detail || `HTTP ${res.status}`);
			}

			setEntregaAdmin(cuerpo);
			setEntregas((prev) =>
				prev.map((e) => (e.id === cuerpo.id ? cuerpo : e)),
			);
			setAvisoCorreccion(
				cuerpo.nota !== null ? `Nota: ${cuerpo.nota}` : "",
			);
		} catch (err) {
			setAvisoCorreccion(`Error: ${err.message}`);
		} finally {
			setCorrigiendo(false);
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
		datos?.examen && (datos.estado === "abierto" || yaEntregado || isAdmin);

	const respuestasVisibles = entregaAdmin
		? Object.fromEntries(
				entregaAdmin.respuestas.map((r) => [r.pregunta_id, r.valor]),
			)
		: respuestas;

	const soloLectura = yaEntregado || entregaAdmin != null;

	const puntos = entregaAdmin
		? puntuaciones
		: Object.fromEntries(
				(datos?.entrega?.puntuaciones ?? []).map((p) => [
					p.pregunta_id,
					String(p.puntuacion),
				]),
			);

	const elegirEntrega = (id) => {
		const entrega = entregas.find((e) => String(e.id) === id) || null;
		setEntregaAdmin(entrega);
		setPuntuaciones(
			Object.fromEntries(
				(entrega?.puntuaciones ?? []).map((p) => [
					p.pregunta_id,
					String(p.puntuacion),
				]),
			),
		);
		setAnotacion(entrega?.anotacion ?? "");
	};

	const puntuar = (preguntaId, valor) => {
		setPuntuaciones((prev) => ({ ...prev, [preguntaId]: valor }));
	};

	const totalEntregas = entregas.length;
	const mostrarPorcentajes = isAdmin && !entregaAdmin && totalEntregas > 0;

	const porcentajeOpcion = (preguntaId, indice) => {
		if (totalEntregas === 0) return 0;
		const votos = entregas.filter((e) =>
			(e.respuestas ?? []).some(
				(r) =>
					Number(r.pregunta_id) === Number(preguntaId) &&
					String(r.valor) === String(indice),
			),
		).length;
		return Math.round((votos / totalEntregas) * 100);
	};

	const bloquePuntuacion = (p) =>
		entregaAdmin && (
			<div className="examen-puntuacion">
				{[0, 0.5, 1].map((valor) => (
					<button
						type="button"
						key={valor}
						className={
							puntuaciones[p.id] === String(valor)
								? "examen-puntuacion-btn activo"
								: "examen-puntuacion-btn"
						}
						onClick={() => puntuar(p.id, String(valor))}
					>
						{valor === 0
							? "Mal"
							: valor === 0.5
								? "Mas o menos.."
								: "Perfe"}
					</button>
				))}
			</div>
		);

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
				<div className="top-section examen-top">
					<div>
						<h2>{datos.examen.titulo}</h2>
						<div className="top-section-h2-down">
							<span>{datos.examen.descripcion}</span>
						</div>
					</div>
					{isAdmin && entregas.length > 0 && (
						<select
							className="examen-selector"
							value={entregaAdmin ? String(entregaAdmin.id) : ""}
							onChange={(e) => elegirEntrega(e.target.value)}
						>
							<option value="">Ver entrega de...</option>
							{entregas.map((e) => (
								<option key={e.id} value={e.id}>
									{e.usuario_nombre} —{" "}
									{e.nota !== null
										? "Corregido"
										: "Sin corregir"}
								</option>
							))}
						</select>
					)}
				</div>
			)}

			{datos && (
				<div className="inset-section">
					{datos.estado === "proximo" && !entregaAdmin && (
						<p>Aun no es el examen, ponte a estudiar.</p>
					)}

					{datos.estado === "cerrado" &&
						!yaEntregado &&
						!entregaAdmin &&
						!isAdmin && (
							<p>El examen ya se termino, haberte dao prisa</p>
						)}

					{datos.estado === "cerrado" &&
						yaEntregado &&
						!entregaAdmin &&
						!isAdmin && (
							<p>
								El examen ya se termino. Estas son tus
								respuestas.
							</p>
						)}

					{mostrarExamen && (
						<div className="examen-preguntas">
							{datos.examen.preguntas
								.filter((p) => p.tipo === "test")
								.map((p) => (
									<div className="examen-pregunta" key={p.id}>
										<div className="examen-enunciado-puntuacion">
											<p className="examen-enunciado">
												{p.orden}. {p.enunciado}
											</p>
											{bloquePuntuacion(p)}
										</div>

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
													data-puntos={puntos[p.id]}
													key={i}
												>
													<input
														type="radio"
														name={"p" + p.id}
														value={String(i)}
														checked={
															respuestasVisibles[
																p.id
															] === String(i)
														}
														onChange={() =>
															responder(
																p.id,
																String(i),
															)
														}
														disabled={soloLectura}
													></input>
													{p.opciones_imagenes ? (
														<img
															src={op}
															alt={`Opcion ${i + 1}`}
														/>
													) : (
														<span>{op}</span>
													)}
													{mostrarPorcentajes &&
														respuestasVisibles[
															p.id
														] !== undefined && (
															<span className="examen-opcion-porcentaje">
																{porcentajeOpcion(
																	p.id,
																	i,
																)}
																%
															</span>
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
										<div className="examen-enunciado-puntuacion">
											<p className="examen-enunciado">
												{p.orden}. {p.enunciado}
											</p>
											{bloquePuntuacion(p)}
										</div>

										{p.imagen && (
											<img
												className="examen-imagen"
												src={p.imagen}
												alt={`Imagen de la pregunta ${p.orden}`}
											></img>
										)}

										<textarea
											className="examen-textarea"
											data-puntos={puntos[p.id]}
											maxLength={p.max_caracteres}
											rows={6}
											placeholder="Escribe aqui tu respuesta"
											value={
												respuestasVisibles[p.id] || ""
											}
											onChange={(e) =>
												responder(p.id, e.target.value)
											}
											disabled={soloLectura}
										/>

										<p className="examen-limite">
											{
												(respuestasVisibles[p.id] || "")
													.length
											}{" "}
											/ {p.max_caracteres}
										</p>
									</div>
								))}
						</div>
					)}

					{mostrarExamen && !entregaAdmin && !isAdmin && (
						<div className="form-actions examen-acciones">
							{yaEntregado ? (
								<div className="examen-aviso-superior examen-resultado">
									<p className="examen-aviso">
										{datos.entrega.nota === null
											? "Aun sin corregir"
											: `Nota: ${datos.entrega.nota}`}
									</p>
									{datos.entrega.anotacion && (
										<p className="examen-anotacion">
											{datos.entrega.anotacion}
										</p>
									)}
								</div>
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

					{mostrarExamen && entregaAdmin && (
						<div className="form-actions examen-acciones">
							<div className="examen-aviso-superior">
								<p className="examen-aviso">
									{avisoCorreccion ||
										(entregaAdmin.nota !== null
											? `Nota: ${entregaAdmin.nota}`
											: `Examen de ${entregaAdmin.usuario_nombre} — sin corregir`)}
								</p>

								<button
									type="button"
									className="btn-save"
									onClick={guardarCorreccion}
									disabled={
										corrigiendo ||
										(Object.keys(puntuaciones).length ===
											0 &&
											anotacion.trim() === "")
									}
								>
									Guardar correccion
								</button>
							</div>

							<textarea
								className="examen-textarea examen-anotacion-input"
								rows={3}
								maxLength={500}
								placeholder={`Anotacion para ${entregaAdmin.usuario_nombre}...`}
								value={anotacion}
								onChange={(e) => setAnotacion(e.target.value)}
							/>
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
