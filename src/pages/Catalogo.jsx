import { useCallback, useEffect, useState } from "react";
import client from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import ProductCard from "../components/ProductCard";
import Spinner from "../components/Spinner";
import BlockchainBadge from "../components/BlockchainBadge";

const PEDIDOS_POR_PAGINA = 15;

function formatearFecha(valor) {
  if (!valor) return "—";
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? String(valor) : d.toLocaleString("es-AR");
}

export default function Catalogo() {
  const toast = useToast();
  const { usuario } = useAuth();
  const esAdmin = usuario?.rol === "admin";

  const [articulos, setArticulos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState("");

  // Historial real de pedidos del usuario logueado (consulta al backend,
  // ya no vive solo en el navegador — así se ve el historial completo de
  // la cuenta, no solo lo pedido en la pestaña actual).
  const [misPedidos, setMisPedidos] = useState([]);
  const [misPedidosCargando, setMisPedidosCargando] = useState(false);
  const [misPedidosError, setMisPedidosError] = useState("");

  // Ids pedidos recién creados en esta carga de página: el badge de
  // blockchain espera a que aparezcan en la cola en vez de mostrarlos como
  // "Sin registro" apenas se crean (ver BlockchainBadge). No necesita
  // persistir entre recargas, solo durante la sesión de uso actual.
  const [recienCreados, setRecienCreados] = useState(() => new Set());

  // --- Pestaña activa del box de pedidos: los admin arrancan viendo
  // "todos", el resto de los clientes solo tiene la pestaña "sesion" ---
  const [tabPedidos, setTabPedidos] = useState(esAdmin ? "todos" : "sesion");

  const cargarMisPedidos = useCallback(async () => {
    setMisPedidosCargando(true);
    setMisPedidosError("");
    try {
      const { data } = await client.get("/pedidos/mios");
      setMisPedidos(data);
    } catch (err) {
      setMisPedidosError(
        err.response?.status === 401
          ? "Tu sesión expiró. Volvé a iniciar sesión."
          : "No se pudo cargar tu historial de pedidos."
      );
    } finally {
      setMisPedidosCargando(false);
    }
  }, []);

  // Se carga apenas el usuario queda disponible, y de nuevo si cambia la
  // cuenta logueada en la misma pestaña (logout + login de otro usuario).
  useEffect(() => {
    if (usuario?.sub) {
      cargarMisPedidos();
    } else {
      setMisPedidos([]);
    }
  }, [usuario?.sub, cargarMisPedidos]);

  // --- Todos los pedidos (solo admin) ---
  const [todosPedidos, setTodosPedidos] = useState([]);
  const [todosCargando, setTodosCargando] = useState(false);
  const [todosError, setTodosError] = useState("");
  const [pagina, setPagina] = useState(1);

  const cargarCatalogo = useCallback(async () => {
    setCargando(true);
    setErrorCarga("");
    try {
      const { data } = await client.get("/catalogo/articulos");
      setArticulos(data);
    } catch (err) {
      setErrorCarga(
        err.response?.status === 401
          ? "Tu sesión expiró. Volvé a iniciar sesión."
          : "No pudimos cargar el catálogo. Reintentá en unos segundos."
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarCatalogo();
  }, [cargarCatalogo]);

  const cargarTodosPedidos = useCallback(async () => {
    setTodosCargando(true);
    setTodosError("");
    try {
      const { data } = await client.get("/pedidos");
      setTodosPedidos(data);
      setPagina(1);
    } catch (err) {
      setTodosError(
        err.response?.status === 401
          ? "Tu sesión expiró. Volvé a iniciar sesión."
          : "No se pudo cargar el listado de pedidos."
      );
    } finally {
      setTodosCargando(false);
    }
  }, []);

  useEffect(() => {
    if (esAdmin && tabPedidos === "todos") {
      cargarTodosPedidos();
    }
  }, [esAdmin, tabPedidos, cargarTodosPedidos]);

  async function handlePedir(articulo, cantidad) {
    try {
      // El backend ya no necesita el usuarioId en el body: lo toma del JWT
      // (el Gateway lo propaga como header hacia Pedidos — ver Fase 1.10
      // de la guía de cierre de gaps).
      const { data } = await client.post("/pedidos", {
        articuloId: articulo.id,
        cantidad,
      });

      toast.success(`Pedido confirmado: ${cantidad} × ${articulo.nombre}`);
      setRecienCreados((set) => {
        const actualizado = new Set(set);
        actualizado.add(data.pedidoId);
        return actualizado;
      });
      cargarCatalogo(); // refresca el stock mostrado tras la reserva
      cargarMisPedidos(); // refleja el pedido recién hecho en tu historial real
      if (esAdmin && tabPedidos === "todos") {
        cargarTodosPedidos(); // refleja el pedido recién hecho en el listado global
      }
    } catch (err) {
      const status = err.response?.status;
      if (status === 409) {
        toast.error(`Sin stock suficiente de "${articulo.nombre}".`);
      } else if (status === 503) {
        toast.error("El sistema está temporalmente ocupado. Probá de nuevo en unos segundos.");
      } else if (status === 401) {
        toast.error("Tu sesión expiró. Volvé a iniciar sesión.");
      } else {
        toast.error("No pudimos registrar el pedido. Intentá nuevamente.");
      }
      throw err; // para que ProductCard no limpie su estado de "cantidad" si algo falló feo
    }
  }

  const claveFecha = todosPedidos.length > 0
    ? Object.keys(todosPedidos[0]).find((k) => /fecha|creado|created/i.test(k))
    : null;

  const totalPaginas = Math.max(1, Math.ceil(todosPedidos.length / PEDIDOS_POR_PAGINA));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pedidosPagina = todosPedidos.slice(
    (paginaSegura - 1) * PEDIDOS_POR_PAGINA,
    paginaSegura * PEDIDOS_POR_PAGINA
  );

  const mostrarBoxPedidos =
    esAdmin || misPedidos.length > 0 || misPedidosCargando || !!misPedidosError;

  const claveFechaPropios = misPedidos.length > 0
    ? Object.keys(misPedidos[0]).find((k) => /fecha|creado|created/i.test(k))
    : null;

  function nombreArticulo(articuloId) {
    return articulos.find((a) => a.id === articuloId)?.nombre ?? `Artículo #${articuloId}`;
  }

  return (
    <div className="container">
      <div className="page-header">
        <h1>Catálogo</h1>
        <button className="btn btn-ghost" onClick={cargarCatalogo} disabled={cargando}>
          Actualizar
        </button>
      </div>

      {errorCarga && <div className="alert alert-error">{errorCarga}</div>}

      {cargando ? (
        <div className="grid-productos">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="card product-card">
              <div className="skeleton" style={{ height: 90 }} />
              <div className="skeleton" style={{ height: 16, width: "70%" }} />
              <div className="skeleton" style={{ height: 20, width: "40%" }} />
            </div>
          ))}
        </div>
      ) : articulos.length === 0 ? (
        <div className="empty-state">Todavía no hay artículos cargados en el catálogo.</div>
      ) : (
        <div className="grid-productos">
          {articulos.map((a) => (
            <ProductCard key={a.id} articulo={a} onPedir={handlePedir} />
          ))}
        </div>
      )}

      {mostrarBoxPedidos && (
        <section className="card" style={{ marginBottom: "2rem" }}>
          {esAdmin ? (
            <div className="tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tabPedidos === "todos"}
                className={`tab-btn ${tabPedidos === "todos" ? "tab-btn-activo" : ""}`}
                onClick={() => setTabPedidos("todos")}
              >
                Todos los pedidos
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tabPedidos === "sesion"}
                className={`tab-btn ${tabPedidos === "sesion" ? "tab-btn-activo" : ""}`}
                onClick={() => setTabPedidos("sesion")}
              >
                Tus pedidos
              </button>
            </div>
          ) : (
            <h2 style={{ marginTop: 0, fontSize: "1.1rem" }}>Tus pedidos</h2>
          )}

          {tabPedidos === "sesion" || !esAdmin ? (
            <>
              {misPedidosError && <div className="alert alert-error">{misPedidosError}</div>}
              {misPedidosCargando ? (
                <Spinner />
              ) : misPedidos.length === 0 ? (
                <p style={{ fontSize: "0.9rem", color: "var(--color-texto-suave)" }}>
                  Todavía no hiciste ningún pedido.
                </p>
              ) : (
              <div style={{ overflowX: "auto" }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Artículo</th>
                      <th>Cantidad</th>
                      <th>Precio unitario</th>
                      <th>Total</th>
                      {claveFechaPropios && <th>Fecha</th>}
                      <th>Blockchain</th>
                    </tr>
                  </thead>
                  <tbody>
                    {misPedidos.map((p) => (
                      <tr key={p.id}>
                        <td>{p.id}</td>
                        <td>{nombreArticulo(p.articulo_id)}</td>
                        <td>{p.cantidad}</td>
                        <td>${Number(p.precio_historico).toFixed(2)}</td>
                        <td>${Number(p.importe_total).toFixed(2)}</td>
                        {claveFechaPropios && <td>{formatearFecha(p[claveFechaPropios])}</td>}
                        <td>
                          <BlockchainBadge
                            pedidoId={p.id}
                            esAdmin={esAdmin}
                            reciente={recienCreados.has(p.id)}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              )}
            </>
          ) : (
            <>
              {todosError && <div className="alert alert-error">{todosError}</div>}
              {todosCargando ? (
                <Spinner />
              ) : todosPedidos.length === 0 ? (
                <p style={{ fontSize: "0.9rem", color: "var(--color-texto-suave)" }}>Todavía no hay pedidos.</p>
              ) : (
                <>
                  <div style={{ overflowX: "auto" }}>
                    <table className="table">
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th>Cliente</th>
                          <th>Artículo</th>
                          <th>Cantidad</th>
                          <th>Precio unitario</th>
                          <th>Total</th>
                          {claveFecha && <th>Fecha</th>}
                          <th>Blockchain</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pedidosPagina.map((p) => (
                          <tr key={p.id}>
                            <td>{p.id}</td>
                            <td>
                              {p.nombre_cliente || (
                                <span
                                  style={{ color: "var(--color-texto-suave)" }}
                                  title="Pedido anterior a este cambio: no se guardó el nombre"
                                >
                                  {p.usuario_id}
                                </span>
                              )}
                            </td>
                            <td>{p.articulo_id}</td>
                            <td>{p.cantidad}</td>
                            <td>${Number(p.precio_historico).toFixed(2)}</td>
                            <td>${Number(p.importe_total).toFixed(2)}</td>
                            {claveFecha && <td>{formatearFecha(p[claveFecha])}</td>}
                            <td><BlockchainBadge pedidoId={p.id} esAdmin reciente={recienCreados.has(p.id)} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {totalPaginas > 1 && (
                    <div className="paginado">
                      <button
                        className="btn btn-ghost"
                        type="button"
                        disabled={paginaSegura <= 1}
                        onClick={() => setPagina((p) => p - 1)}
                      >
                        ← Anterior
                      </button>
                      <span>
                        Página {paginaSegura} de {totalPaginas} ({todosPedidos.length} pedidos)
                      </span>
                      <button
                        className="btn btn-ghost"
                        type="button"
                        disabled={paginaSegura >= totalPaginas}
                        onClick={() => setPagina((p) => p + 1)}
                      >
                        Siguiente →
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
