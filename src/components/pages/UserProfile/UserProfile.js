import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { apiFetch, clearApiCache } from "../../../hooks/useApi";
import LoadingScreen from "../../common/LoadingScreen/LoadingScreen";
import "./UserProfile.css";

function UserProfile() {
	const [examenResumen, setExamenResumen] = useState(null);
	const [cargandoExamen, setCargandoExamen] = useState(true);

	useEffect(() => {
		let cancelado = false;

		const cargarResumen = async () => {
			try {
				clearApiCache("/api/examenes");
				const res = await apiFetch("/api/examenes/resumen");
				if (!res.ok) return;
				const json = await res.json();
				if (cancelado) return;
				const desfase =
					new Date(json.servidor_ahora).getTime() - Date.now();
				setExamenResumen({ ...json, desfase });
			} catch {
			} finally {
				if (!cancelado) setCargandoExamen(false);
			}
		};

		cargarResumen();

		return () => {
			cancelado = true;
		};
	}, []);

	return (
		<div className="main-container">
			<LoadingScreen visible={cargandoExamen} />
			<div className="top-section">
				<h2>Examenes</h2>
				<div className="top-section-h2-down">
					Pruebas P.A.T en las que participaste
				</div>
			</div>
			<div className="inset-section">
				{examenResumen && (
					<Link to="/examen" className="examen-resumen inset-section">
						<div className="examen-resumen-info">
							<span className="examen-resumen-titulo">
								{examenResumen.titulo}
							</span>
							<span className="examen-resumen-descripcion">
								{examenResumen.descripcion}
							</span>
						</div>
					</Link>
				)}
			</div>
		</div>
	);
}

export default UserProfile;
