import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useNotify } from '../context/NotificationContext';
import Loading from '../components/ui/Loading';
import Button from '../components/ui/Button';
import Icon from '../components/ui/Icon';
import Badge from '../components/ui/Badge';
import PageHeader from '../components/ui/PageHeader';
import Table, { EntityCell } from '../components/ui/Table';
import DetailModal, { DetailActions, DetailItem, DetailList } from '../components/ui/DetailModal';
import { exportLibroCompleto } from '../utils/exportLibroCompleto';
import styles from './Dashboard.module.css';

const quickLinks = [
  { to: '/ventas?nuevo=1', label: 'Registrar venta', icon: 'receipt' },
  { to: '/compras?nuevo=1', label: 'Registrar compra', icon: 'cart' },
  { to: '/lotes?nuevo=1', label: 'Registrar lote', icon: 'layers' },
  { to: '/consignaciones?nuevo=1', label: 'Registrar consignación', icon: 'truck' },
];

function isLowStock(stock, minimo) {
  return minimo !== null && minimo !== undefined && stock < minimo;
}

function stockBadge(stock, minimo) {
  if (minimo === null || minimo === undefined) {
    return <Badge tone="neutral">Sin mínimo</Badge>;
  }
  return isLowStock(stock, minimo)
    ? <Badge tone="low">Stock bajo</Badge>
    : <Badge tone="ok">Normal</Badge>;
}

function formatPrice(value) {
  return `$${value.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`;
}

export default function Dashboard() {
  const { notify } = useNotify();
  const navigate = useNavigate();
  const [exporting, setExporting] = useState(false);
  const [mpDetail, setMpDetail] = useState(null);
  const [productDetail, setProductDetail] = useState(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get('/dashboard/stock'),
  });

  if (error) return <p className={styles.errorMsg}>No se pudo cargar el resumen: {error.message}</p>;
  if (isLoading || !data) return <Loading />;

  const materiasPrimas = data.materiasPrimas ?? [];
  const productos = data.productos ?? [];
  const alertasMP = data.alertasMP ?? [];
  const alertasProductos = data.alertasProductos ?? [];
  const vencimientos = data.alertasVencimiento ?? [];
  const alertasStock = [
    ...alertasMP.map((mp) => ({
      id: `mp-${mp.id}`,
      tipo: 'Materia prima',
      nombre: mp.nombre,
      detalle: `Stock actual: ${mp.stockActual} ${mp.unidadMedida} · Mínimo: ${mp.stockMinimo} ${mp.unidadMedida}`,
    })),
    ...alertasProductos.map((pt) => ({
      id: `pt-${pt.id}`,
      tipo: 'Producto terminado',
      nombre: pt.nombre,
      detalle: `En depósito: ${pt.stockEnDeposito} u · Mínimo: ${pt.stockMinimo} u`,
    })),
  ];
  const totalAlertas = alertasStock.length + vencimientos.length;

  const handleExportAll = async () => {
    setExporting(true);
    try {
      await exportLibroCompleto();
    } catch (err) {
      notify(err, 'error');
    } finally {
      setExporting(false);
    }
  };

  const mpColumns = [
    {
      key: 'nombre',
      label: 'Materia prima',
      render: (r) => (
        <EntityCell
          icon="leaf"
          name={r.nombre}
          subtitle={r.categoriaNombre ?? 'Sin categoría'}
          onClick={() => setMpDetail(r)}
          ariaLabel={`Ver detalle de ${r.nombre}`}
        />
      ),
    },
    {
      key: 'stockActual',
      label: 'Stock',
      align: 'right',
      render: (r) => (
        <span className={isLowStock(r.stockActual, r.stockMinimo) ? styles.lowValue : undefined}>
          {r.stockActual} {r.unidadMedida}
        </span>
      ),
    },
    { key: 'stockMinimo', label: 'Mínimo', align: 'right', render: (r) => r.stockMinimo ?? '—' },
    { key: 'estado', label: 'Estado', render: (r) => stockBadge(r.stockActual, r.stockMinimo) },
  ];

  const productColumns = [
    {
      key: 'nombre',
      label: 'Producto',
      render: (r) => (
        <EntityCell
          icon="box"
          name={r.nombre}
          subtitle={r.categoriaNombre ?? 'Sin categoría'}
          onClick={() => setProductDetail(r)}
          ariaLabel={`Ver detalle de ${r.nombre}`}
        />
      ),
    },
    {
      key: 'stockEnDeposito',
      label: 'En depósito',
      align: 'right',
      render: (r) => (
        <span className={isLowStock(r.stockEnDeposito, r.stockMinimo) ? styles.lowValue : undefined}>
          {r.stockEnDeposito} u
        </span>
      ),
    },
    { key: 'stockConsignado', label: 'Consignado', align: 'right', render: (r) => `${r.stockConsignado ?? 0} u` },
    { key: 'precioVenta', label: 'Precio', align: 'right', render: (r) => formatPrice(r.precioVenta) },
    { key: 'stockMinimo', label: 'Mínimo', align: 'right', render: (r) => r.stockMinimo ?? '—' },
    { key: 'estado', label: 'Estado', render: (r) => stockBadge(r.stockEnDeposito, r.stockMinimo) },
  ];

  return (
    <div>
      <PageHeader
        title="Resumen"
        description="Estado del inventario, alertas y vencimientos."
      >
        <Button variant="ghost" disabled={exporting} onClick={handleExportAll}>
          <Icon name="download" size={16} />
          {exporting ? 'Exportando…' : 'Exportar libro completo'}
        </Button>
        <Button onClick={() => navigate('/ventas?nuevo=1')}>
          <Icon name="plus" size={16} />
          Registrar venta
        </Button>
      </PageHeader>

      <div className={styles.kpiGrid}>
        <article className={styles.kpi}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Materias primas</span>
            <span className={styles.kpiIcon}><Icon name="leaf" size={18} /></span>
          </div>
          <span className={styles.kpiValue}>{materiasPrimas.length}</span>
          <span className={styles.kpiFoot}>Registradas en inventario</span>
        </article>

        <article className={styles.kpi}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Productos terminados</span>
            <span className={styles.kpiIcon}><Icon name="box" size={18} /></span>
          </div>
          <span className={styles.kpiValue}>{productos.length}</span>
          <span className={styles.kpiFoot}>Registrados en inventario</span>
        </article>

        <article className={`${styles.kpi} ${alertasStock.length > 0 ? styles.kpiAlert : ''}`}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Alertas de stock</span>
            <span className={styles.kpiIcon}><Icon name="alert" size={18} /></span>
          </div>
          <span className={styles.kpiValue}>{alertasStock.length}</span>
          <span className={styles.kpiFoot}>
            {alertasStock.length > 0 ? 'Requieren reposición' : 'Sin alertas pendientes'}
          </span>
        </article>

        <article className={`${styles.kpi} ${vencimientos.length > 0 ? styles.kpiAlert : ''}`}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Lotes vencidos</span>
            <span className={styles.kpiIcon}><Icon name="clock" size={18} /></span>
          </div>
          <span className={styles.kpiValue}>{vencimientos.length}</span>
          <span className={styles.kpiFoot}>
            {vencimientos.length > 0 ? 'Con stock en depósito' : 'Sin vencimientos pendientes'}
          </span>
        </article>
      </div>

      <div className={styles.dashboardGrid}>
        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h2 className={styles.cardTitle}>Alertas de inventario</h2>
              <p className={styles.cardSub}>Stock mínimo y vencimientos que requieren revisión.</p>
            </div>
            {totalAlertas > 0 && <Badge tone="low">{totalAlertas} {totalAlertas === 1 ? 'alerta' : 'alertas'}</Badge>}
          </div>

          <div className={styles.cardBody}>
            {totalAlertas === 0 ? (
              <p className={styles.emptyState}>No hay alertas de inventario.</p>
            ) : (
              <>
                {alertasStock.length > 0 && (
                  <div className={styles.alertGroup}>
                    <h3 className={styles.groupTitle}>Stock mínimo</h3>
                    {alertasStock.map((alerta) => (
                      <div key={alerta.id} className={styles.alertRow}>
                        <div className={styles.alertMain}>
                          <span className={styles.alertName}>{alerta.nombre}</span>
                          <span className={styles.alertMeta}>{alerta.tipo} · {alerta.detalle}</span>
                        </div>
                        <Badge tone="low">Reponer</Badge>
                      </div>
                    ))}
                  </div>
                )}

                {vencimientos.length > 0 && (
                  <div className={styles.alertGroup}>
                    <h3 className={styles.groupTitle}>Vencimientos</h3>
                    {vencimientos.map((av, i) => (
                      <div key={`${av.loteId}-${i}`} className={styles.alertRow}>
                        <div className={styles.alertMain}>
                          <span className={styles.alertName}>{av.productoNombre}</span>
                          <span className={styles.alertMeta}>
                            Lote #{av.loteId} · Vencido el {av.fechaVencimiento}
                          </span>
                        </div>
                        <Badge tone="out">Vencido</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h2 className={styles.cardTitle}>Accesos rápidos</h2>
              <p className={styles.cardSub}>Altas frecuentes de la operación diaria.</p>
            </div>
          </div>

          <div className={styles.cardBody}>
            <div className={styles.quickList}>
              {quickLinks.map((item) => (
                <Link key={item.to} to={item.to} className={styles.quickLink}>
                  <span className={styles.quickIcon}><Icon name={item.icon} size={18} /></span>
                  <span className={styles.quickLabel}>{item.label}</span>
                  <Icon name="arrowRight" size={16} className={styles.quickArrow} />
                </Link>
              ))}
            </div>
          </div>
        </section>
      </div>

      <div className={styles.tablesGrid}>
        <section>
          <div className={styles.tableHeader}>
            <h2 className={styles.cardTitle}>Materias primas</h2>
            <Link to="/materias-primas" className={styles.tableLink}>Ver materias primas</Link>
          </div>
          <Table
            compact
            columns={mpColumns}
            data={materiasPrimas}
            rowClassName={(r) => (isLowStock(r.stockActual, r.stockMinimo) ? styles.lowRow : undefined)}
            emptyMessage="No hay materias primas registradas."
          />
        </section>

        <section>
          <div className={styles.tableHeader}>
            <h2 className={styles.cardTitle}>Productos terminados</h2>
            <Link to="/productos" className={styles.tableLink}>Ver productos</Link>
          </div>
          <Table
            compact
            columns={productColumns}
            data={productos}
            rowClassName={(r) => (isLowStock(r.stockEnDeposito, r.stockMinimo) ? styles.lowRow : undefined)}
            emptyMessage="No hay productos terminados registrados."
          />
        </section>
      </div>

      <DetailModal
        isOpen={!!mpDetail}
        onClose={() => setMpDetail(null)}
        title={mpDetail ? mpDetail.nombre : 'Detalle de materia prima'}
        subtitle={mpDetail ? `Materia prima · ID ${mpDetail.id}` : ''}
      >
        {mpDetail && (
          <>
            <DetailList>
              <DetailItem label="Categoría">{mpDetail.categoriaNombre ?? 'Sin categoría'}</DetailItem>
              <DetailItem label="Unidad de medida">{mpDetail.unidadMedida}</DetailItem>
              <DetailItem label="Stock actual">{mpDetail.stockActual} {mpDetail.unidadMedida}</DetailItem>
              <DetailItem label="Stock mínimo">
                {mpDetail.stockMinimo != null ? `${mpDetail.stockMinimo} ${mpDetail.unidadMedida}` : 'Sin mínimo'}
              </DetailItem>
              <DetailItem label="Estado">{stockBadge(mpDetail.stockActual, mpDetail.stockMinimo)}</DetailItem>
            </DetailList>
            <DetailActions>
              <Button variant="ghost" onClick={() => setMpDetail(null)}>Cerrar</Button>
            </DetailActions>
          </>
        )}
      </DetailModal>

      <DetailModal
        isOpen={!!productDetail}
        onClose={() => setProductDetail(null)}
        title={productDetail ? productDetail.nombre : 'Detalle de producto'}
        subtitle={productDetail ? `Producto terminado · ID ${productDetail.id}` : ''}
      >
        {productDetail && (
          <>
            <DetailList>
              <DetailItem label="Categoría">{productDetail.categoriaNombre ?? 'Sin categoría'}</DetailItem>
              <DetailItem label="Precio de venta">{formatPrice(productDetail.precioVenta)}</DetailItem>
              <DetailItem label="En depósito">{productDetail.stockEnDeposito} u</DetailItem>
              <DetailItem label="Consignado">{productDetail.stockConsignado ?? 0} u</DetailItem>
              <DetailItem label="Stock total">{productDetail.stockTotal ?? ((productDetail.stockEnDeposito ?? 0) + (productDetail.stockConsignado ?? 0))} u</DetailItem>
              <DetailItem label="Stock mínimo">
                {productDetail.stockMinimo != null ? `${productDetail.stockMinimo} u` : 'Sin mínimo'}
              </DetailItem>
              <DetailItem label="Estado">{stockBadge(productDetail.stockEnDeposito, productDetail.stockMinimo)}</DetailItem>
            </DetailList>
            <DetailActions>
              <Button variant="ghost" onClick={() => setProductDetail(null)}>Cerrar</Button>
            </DetailActions>
          </>
        )}
      </DetailModal>
    </div>
  );
}
