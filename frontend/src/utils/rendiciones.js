export function rendidoPorLineaDesde(rendiciones) {
  const rendido = new Map();
  (rendiciones ?? []).forEach((r) => {
    (r.productos ?? []).forEach((p) => {
      const previo = rendido.get(p.lineaConsignacionId) ?? 0;
      rendido.set(p.lineaConsignacionId, previo + p.cantidadVendida + p.cantidadDevuelta);
    });
  });
  return rendido;
}
