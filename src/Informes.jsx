import { useEffect, useMemo, useState } from 'react';
import { BarChart2, ShoppingCart, TrendingUp, Calendar, RefreshCw, CalendarDays } from 'lucide-react';

const formatCurrency = (value) => `$${Number(value || 0).toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatUnits = (value) => Number(value || 0).toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

const toArray = (data) => (Array.isArray(data) ? data : (data?.results || []));

const getDateFromSale = (sale) => {
  const raw = sale.fecha || sale.created_at || sale.fecha_movimiento || sale.timestamp;
  const parsed = raw ? new Date(raw) : null;
  return parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
};

export default function Informes() {
  const [ventas, setVentas] = useState([]);
  const [productos, setProductos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [ultimaActualizacion, setUltimaActualizacion] = useState(null);
  const [chartMetric, setChartMetric] = useState('monto');
  const [chartRangeDays, setChartRangeDays] = useState(30);
  const [chartView, setChartView] = useState('bars');

  const cargarDatos = async () => {
    setLoading(true);
    setError('');

    try {
      const token = localStorage.getItem('access_token');
      const headers = { Authorization: `Bearer ${token}` };

      const [resProductos, resMovimientos] = await Promise.all([
        fetch('https://beerx.onrender.com/inventario/api/productos/', { headers, cache: 'no-store' }),
        fetch('https://beerx.onrender.com/inventario/api/movimientos/', { headers, cache: 'no-store' })
      ]);

      if (!resProductos.ok || !resMovimientos.ok) {
        throw new Error('No se pudieron cargar todos los datos de informes.');
      }

      const dataProductos = toArray(await resProductos.json());
      const dataMovimientos = toArray(await resMovimientos.json());
      const soloVentas = dataMovimientos.filter((m) => (m.tipo_movimiento || m.tipo || '').toString().toUpperCase() === 'SALIDA');

      setProductos(dataProductos);
      setVentas(soloVentas);
      setUltimaActualizacion(new Date());
    } catch (loadError) {
      setError('No se pudieron cargar los informes en este momento.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  const productPriceMap = useMemo(() => {
    const map = new Map();
    productos.forEach((product) => {
      const price = Number(product.precio_unitario ?? product.precio ?? product.price ?? 0);
      map.set(String(product.id), Number.isFinite(price) ? price : 0);
    });
    return map;
  }, [productos]);

  const ventaNormalizada = useMemo(() => {
    return ventas.map((venta) => {
      const productId = venta.producto_id ?? venta.product_id ?? venta.producto?.id ?? venta.producto;
      const cantidad = Number(venta.cantidad ?? venta.cantidad_vendida ?? venta.amount ?? 0);
      const quantity = Number.isFinite(cantidad) ? cantidad : 0;
      const price = Number(venta.precio_unitario ?? venta.precio ?? productPriceMap.get(String(productId)) ?? 0);
      const unitPrice = Number.isFinite(price) ? price : 0;
      const date = getDateFromSale(venta);

      return {
        id: venta.id,
        date,
        quantity,
        amount: quantity * unitPrice
      };
    }).filter((venta) => venta.date);
  }, [ventas, productPriceMap]);

  const resumenGlobal = useMemo(() => {
    const totalVentas = ventaNormalizada.length;
    const totalUnidades = ventaNormalizada.reduce((acc, venta) => acc + venta.quantity, 0);
    const montoTotal = ventaNormalizada.reduce((acc, venta) => acc + venta.amount, 0);
    const ticketPromedio = totalVentas > 0 ? montoTotal / totalVentas : 0;

    return { totalVentas, totalUnidades, montoTotal, ticketPromedio };
  }, [ventaNormalizada]);

  const agruparPorPeriodo = (items, selector) => {
    const groups = new Map();

    items.forEach((item) => {
      const { key, label, sortValue } = selector(item.date);
      const current = groups.get(key) || { key, periodo: label, sortValue, ventas: 0, unidades: 0, monto: 0 };

      current.ventas += 1;
      current.unidades += item.quantity;
      current.monto += item.amount;
      groups.set(key, current);
    });

    return [...groups.values()].sort((a, b) => b.sortValue - a.sortValue);
  };

  const arrDias = useMemo(() => agruparPorPeriodo(ventaNormalizada, (date) => ({
    key: date.toISOString().slice(0, 10),
    label: date.toLocaleDateString('es-CO'),
    sortValue: date.getTime()
  })), [ventaNormalizada]);

  const arrMeses = useMemo(() => agruparPorPeriodo(ventaNormalizada, (date) => ({
    key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
    label: date.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }),
    sortValue: (date.getFullYear() * 100) + date.getMonth()
  })), [ventaNormalizada]);

  const arrAnos = useMemo(() => agruparPorPeriodo(ventaNormalizada, (date) => ({
    key: String(date.getFullYear()),
    label: String(date.getFullYear()),
    sortValue: date.getFullYear()
  })), [ventaNormalizada]);

  const ventasFiltradasParaGraficas = useMemo(() => {
    const range = Number(chartRangeDays);
    if (!Number.isFinite(range) || range <= 0) {
      return ventaNormalizada;
    }

    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setDate(cutoff.getDate() - (range - 1));

    return ventaNormalizada.filter((venta) => venta.date >= cutoff);
  }, [ventaNormalizada, chartRangeDays]);

  const chartDias = useMemo(() => agruparPorPeriodo(ventasFiltradasParaGraficas, (date) => ({
    key: date.toISOString().slice(0, 10),
    label: date.toLocaleDateString('es-CO'),
    sortValue: date.getTime()
  })), [ventasFiltradasParaGraficas]);

  const chartMeses = useMemo(() => agruparPorPeriodo(ventasFiltradasParaGraficas, (date) => ({
    key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
    label: date.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }),
    sortValue: (date.getFullYear() * 100) + date.getMonth()
  })), [ventasFiltradasParaGraficas]);

  const chartData = useMemo(() => {
    const barsLimit = chartRangeDays <= 7 ? 7 : chartRangeDays <= 30 ? 10 : 12;
    const lastDays = [...chartDias].slice(0, barsLimit).reverse();

    const valueByMetric = (item) => {
      if (chartMetric === 'ventas') return item.ventas;
      if (chartMetric === 'unidades') return item.unidades;
      return item.monto;
    };

    const maxValue = Math.max(...lastDays.map((item) => valueByMetric(item)), 0);

    return lastDays.map((item) => ({
      ...item,
      valorGrafica: valueByMetric(item),
      porcentaje: maxValue > 0 ? (valueByMetric(item) / maxValue) * 100 : 0,
      etiquetaCorta: item.periodo,
      tooltip: `${item.periodo}: ${formatCurrency(item.monto)} | ${formatUnits(item.unidades)} uds | ${item.ventas} ventas`
    }));
  }, [chartDias, chartMetric, chartRangeDays]);

  const monthlyLineData = useMemo(() => {
    const lastMonths = [...chartMeses].slice(0, 6).reverse();

    const valueByMetric = (item) => {
      if (chartMetric === 'ventas') return item.ventas;
      if (chartMetric === 'unidades') return item.unidades;
      return item.monto;
    };

    const maxValue = Math.max(...lastMonths.map((item) => valueByMetric(item)), 0);
    const minValue = Math.min(...lastMonths.map((item) => valueByMetric(item)), 0);
    const range = Math.max(maxValue - minValue, 1);

    return lastMonths.map((item, index) => {
      const x = lastMonths.length === 1 ? 50 : (index / (lastMonths.length - 1)) * 100;
      const y = 100 - (((valueByMetric(item) - minValue) / range) * 100);
      return {
        ...item,
        valorGrafica: valueByMetric(item),
        x,
        y
      };
    });
  }, [chartMeses, chartMetric]);

  const chartRangeLabel = useMemo(() => {
    if (chartRangeDays === 7) return 'últimos 7 días';
    if (chartRangeDays === 30) return 'últimos 30 días';
    if (chartRangeDays === 90) return 'últimos 90 días';
    return `últimos ${chartRangeDays} días`;
  }, [chartRangeDays]);

  const metricInfo = useMemo(() => {
    if (chartMetric === 'ventas') {
      return {
        title: 'ventas',
        format: (value) => Number(value || 0).toLocaleString('es-CO'),
        unit: 'ventas'
      };
    }

    if (chartMetric === 'unidades') {
      return {
        title: 'unidades',
        format: (value) => formatUnits(value),
        unit: 'uds'
      };
    }

    return {
      title: 'monto',
      format: (value) => formatCurrency(value),
      unit: 'COP'
    };
  }, [chartMetric]);

  const chartDelta = useMemo(() => {
    if (chartData.length < 2) return null;
    const first = chartData[0].valorGrafica;
    const last = chartData[chartData.length - 1].valorGrafica;
    if (first === 0) return null;
    const delta = ((last - first) / first) * 100;
    return Number.isFinite(delta) ? delta : null;
  }, [chartData]);

  const monthlyPolyline = useMemo(() => {
    return monthlyLineData.map((point) => `${point.x},${point.y}`).join(' ');
  }, [monthlyLineData]);

  const dailyLinePoints = useMemo(() => {
    return chartData.map((item, index) => {
      const x = chartData.length === 1 ? 50 : (index / (chartData.length - 1)) * 100;
      const y = 100 - Math.max(item.porcentaje, 6);
      return { ...item, x, y };
    });
  }, [chartData]);

  const createSmoothPath = (points) => {
    if (!points || points.length === 0) return '';
    if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

    let path = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i += 1) {
      const prev = points[i - 1];
      const curr = points[i];
      const xc = (prev.x + curr.x) / 2;
      const yc = (prev.y + curr.y) / 2;
      path += ` Q ${prev.x} ${prev.y} ${xc} ${yc}`;
      if (i === points.length - 1) {
        path += ` T ${curr.x} ${curr.y}`;
      }
    }

    return path;
  };

  const dailySmoothPath = useMemo(() => createSmoothPath(dailyLinePoints), [dailyLinePoints]);

  const TablaReporte = ({ titulo, datos, tipo }) => {
    const ventasPeriodo = datos.reduce((acc, d) => acc + d.ventas, 0);
    const unidadesPeriodo = datos.reduce((acc, d) => acc + d.unidades, 0);
    const montoPeriodo = datos.reduce((acc, d) => acc + d.monto, 0);

    return (
      <div className="report-card">
        <div className="card-title report-card-title">
          <CalendarDays size={18} color="#D97706" />
          <h3>Ventas por {titulo}</h3>
          <span className="report-period-badge">{datos.length} periodos</span>
        </div>

        <div className="report-summary-row">
          <div>
            <span className="report-summary-label">VENTAS</span>
            <strong>{ventasPeriodo}</strong>
          </div>
          <div>
            <span className="report-summary-label">UNIDADES</span>
            <strong>{formatUnits(unidadesPeriodo)}</strong>
          </div>
          <div>
            <span className="report-summary-label">MONTO</span>
            <strong>{formatCurrency(montoPeriodo)}</strong>
          </div>
        </div>

        <div className="report-table-wrap">
          <table className="report-table">
            <thead>
              <tr>
                <th>{tipo}</th>
                <th>VENTAS</th>
                <th>UNIDADES</th>
                <th>MONTO</th>
              </tr>
            </thead>
            <tbody>
              {datos.length > 0 ? (
                datos.map((d) => (
                  <tr key={`${titulo}-${d.key}`}>
                    <td>{d.periodo}</td>
                    <td>{d.ventas}</td>
                    <td>{formatUnits(d.unidades)}</td>
                    <td>{formatCurrency(d.monto)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="report-empty-cell">Sin datos en este periodo.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  if (loading) {
    return <div className="report-loading-card">Cargando informes de ventas...</div>;
  }

  return (
    <div>
      <div className="view-header">
        <div>
          <h1>Informes</h1>
          <p>Ventas realizadas por día, mes y año</p>
        </div>
        <button className="secondary-button report-refresh-btn" onClick={cargarDatos}>
          <RefreshCw size={16} /> Actualizar
        </button>
      </div>

      {error && <div className="report-error-card">{error}</div>}

      <div className="report-toolbar-note">
        <Calendar size={14} />
        <span>Última actualización: {ultimaActualizacion ? ultimaActualizacion.toLocaleString('es-CO') : 'No disponible'}</span>
      </div>

      <div className="metrics-grid reports-metrics-grid">
        <div className="metric-card">
          <div className="metric-header">
            <h3>Total Ventas</h3>
            <div className="icon-box orange-light"><BarChart2 size={18} color="#D97706" /></div>
          </div>
          <h2>{resumenGlobal.totalVentas}</h2>
          <p className="metric-desc">movimientos de salida</p>
        </div>
        <div className="metric-card">
          <div className="metric-header">
            <h3>Unidades Vendidas</h3>
            <div className="icon-box brown-light"><ShoppingCart size={18} color="#8B5A2B" /></div>
          </div>
          <h2>{formatUnits(resumenGlobal.totalUnidades)}</h2>
          <p className="metric-desc">productos descontados</p>
        </div>
        <div className="metric-card">
          <div className="metric-header">
            <h3>Monto Total</h3>
            <div className="icon-box red-light"><TrendingUp size={18} color="#EF4444" /></div>
          </div>
          <h2>{formatCurrency(resumenGlobal.montoTotal)}</h2>
          <p className="metric-desc">ventas con valor disponible</p>
        </div>
        <div className="metric-card">
          <div className="metric-header">
            <h3>Ticket Promedio</h3>
            <div className="icon-box orange-light"><Calendar size={18} color="#D97706" /></div>
          </div>
          <h2>{formatCurrency(resumenGlobal.ticketPromedio)}</h2>
          <p className="metric-desc">valor promedio por venta</p>
        </div>
      </div>

      <div className="report-card report-chart-card">
        <div className="card-title report-card-title">
          <BarChart2 size={18} color="#D97706" />
          <h3>Comportamiento de Ventas ({chartRangeLabel})</h3>
          <span className="report-period-badge">{chartData.length} dias</span>
        </div>

        <div className="report-chart-toolbar">
          <div className="report-chart-switches">
            <div className="report-metric-switch" role="tablist" aria-label="Seleccionar tipo de grafica">
              <button
                type="button"
                className={`report-switch-btn ${chartView === 'bars' ? 'active' : ''}`}
                onClick={() => setChartView('bars')}
              >Barras</button>
              <button
                type="button"
                className={`report-switch-btn ${chartView === 'line' ? 'active' : ''}`}
                onClick={() => setChartView('line')}
              >Linea</button>
            </div>

            <div className="report-metric-switch" role="tablist" aria-label="Seleccionar metrica de grafica">
              <button
                type="button"
                className={`report-switch-btn ${chartMetric === 'monto' ? 'active' : ''}`}
                onClick={() => setChartMetric('monto')}
              >Monto</button>
              <button
                type="button"
                className={`report-switch-btn ${chartMetric === 'unidades' ? 'active' : ''}`}
                onClick={() => setChartMetric('unidades')}
              >Unidades</button>
              <button
                type="button"
                className={`report-switch-btn ${chartMetric === 'ventas' ? 'active' : ''}`}
                onClick={() => setChartMetric('ventas')}
              >Ventas</button>
            </div>

            <div className="report-metric-switch" role="tablist" aria-label="Seleccionar rango de dias">
              <button
                type="button"
                className={`report-switch-btn ${chartRangeDays === 7 ? 'active' : ''}`}
                onClick={() => setChartRangeDays(7)}
              >7d</button>
              <button
                type="button"
                className={`report-switch-btn ${chartRangeDays === 30 ? 'active' : ''}`}
                onClick={() => setChartRangeDays(30)}
              >30d</button>
              <button
                type="button"
                className={`report-switch-btn ${chartRangeDays === 90 ? 'active' : ''}`}
                onClick={() => setChartRangeDays(90)}
              >90d</button>
            </div>
          </div>

          {chartDelta !== null && (
            <div className={`report-delta-badge ${chartDelta >= 0 ? 'up' : 'down'}`}>
              {chartDelta >= 0 ? '↑' : '↓'} {Math.abs(chartDelta).toFixed(1)}% vs inicio del periodo
            </div>
          )}
        </div>

        {chartData.length > 0 && chartView === 'bars' ? (
          <div className="report-bars-grid">
            {chartData.map((item) => (
              <div key={`chart-${item.key}`} className="report-bar-item">
                <div className="report-bar-amount">{metricInfo.format(item.valorGrafica)}</div>
                <div className="report-bar-track">
                  <div
                    className="report-bar-fill"
                    style={{ height: `${Math.max(item.porcentaje, 6)}%` }}
                    title={item.tooltip}
                  ></div>
                </div>
                <div className="report-bar-label">{item.etiquetaCorta}</div>
              </div>
            ))}
          </div>
        ) : chartData.length > 0 ? (
          <div className="report-line-wrap">
            <svg className="report-line-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Grafica diaria de linea suavizada">
              <path className="report-line-soft-fill" d={`${dailySmoothPath} L 100 100 L 0 100 Z`} />
              <path className="report-line-path" d={dailySmoothPath} />
              {dailyLinePoints.map((point) => (
                <circle
                  key={`daily-point-${point.key}`}
                  className="report-line-dot"
                  cx={point.x}
                  cy={point.y}
                  r="1.7"
                >
                  <title>{point.tooltip}</title>
                </circle>
              ))}
            </svg>
            <div className="report-line-labels">
              {dailyLinePoints.map((point) => (
                <div key={`daily-label-${point.key}`} className="report-line-label-item">
                  <span>{point.periodo}</span>
                  <strong>{metricInfo.format(point.valorGrafica)}</strong>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="report-empty-cell">Sin datos recientes para graficar.</p>
        )}
      </div>

      <div className="report-card report-line-card">
        <div className="card-title report-card-title">
          <TrendingUp size={18} color="#D97706" />
          <h3>Evolución Mensual ({metricInfo.title}, {chartRangeLabel})</h3>
          <span className="report-period-badge">{monthlyLineData.length} meses</span>
        </div>

        {monthlyLineData.length > 1 ? (
          <div className="report-line-wrap">
            <svg className="report-line-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Grafica de evolucion mensual">
              <path className="report-line-soft-fill" d={`${createSmoothPath(monthlyLineData)} L 100 100 L 0 100 Z`} />
              <polyline
                className="report-line-path"
                points={monthlyPolyline}
              />
              {monthlyLineData.map((point) => (
                <circle
                  key={`point-${point.key}`}
                  className="report-line-dot"
                  cx={point.x}
                  cy={point.y}
                  r="1.8"
                >
                  <title>{`${point.periodo}: ${metricInfo.format(point.valorGrafica)} ${metricInfo.unit}`}</title>
                </circle>
              ))}
            </svg>
            <div className="report-line-labels">
              {monthlyLineData.map((point) => (
                <div key={`label-${point.key}`} className="report-line-label-item">
                  <span>{point.periodo}</span>
                  <strong>{metricInfo.format(point.valorGrafica)}</strong>
                </div>
              ))}
            </div>
          </div>
        ) : monthlyLineData.length === 1 ? (
          <div className="report-single-point-card">
            <span>{monthlyLineData[0].periodo}</span>
            <strong>{metricInfo.format(monthlyLineData[0].valorGrafica)}</strong>
            <small>Solo hay un mes con datos en el rango seleccionado.</small>
          </div>
        ) : (
          <p className="report-empty-cell">Sin datos mensuales para graficar.</p>
        )}
      </div>

      <div className="reports-grid">
        <TablaReporte titulo="Día" datos={arrDias} tipo="DÍA" />
        <TablaReporte titulo="Mes" datos={arrMeses} tipo="MES" />
        <TablaReporte titulo="Año" datos={arrAnos} tipo="AÑO" />
      </div>
    </div>
  );
}