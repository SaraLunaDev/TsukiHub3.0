import { useState, useEffect } from "react";

const PAGE_SIZE = 500;

export function useExistingItems(tipo) {
	const [items, setItems] = useState({});

	useEffect(() => {
		let cancelado = false;

		const cargar = async () => {
			const mapa = {};
			let skip = 0;

			try {
				while (true) {
					const res = await fetch(
						`/api/items/tipo/${tipo}?limit=${PAGE_SIZE}&skip=${skip}`,
					);
					if (!res.ok) return;
					const datos = await res.json();
					const pagina = Array.isArray(datos) ? datos : [];

					for (const item of pagina) {
						if (item.external_id == null) continue;
						const clave = String(item.external_id);
						const previo = mapa[clave];
						// Si hay varias filas, gana la de Recomendacion.
						if (
							!previo ||
							(item.estado === "Recomendacion" &&
								previo.estado !== "Recomendacion")
						) {
							mapa[clave] = item;
						}
					}

					if (pagina.length < PAGE_SIZE) break;
					skip += PAGE_SIZE;
				}
			} catch {
				return;
			}

			if (!cancelado) setItems(mapa);
		};

		setItems({});
		cargar();

		return () => {
			cancelado = true;
		};
	}, [tipo]);

	const find = (externalId) => {
		if (externalId == null || externalId === "") return null;
		return items[String(externalId)] || null;
	};

	return { find };
}

export default useExistingItems;
