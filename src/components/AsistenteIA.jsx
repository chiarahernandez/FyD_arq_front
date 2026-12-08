
import { useState, useRef } from "react";

import { consultarAgente } from "../api/agenteIA";
import Spinner from "./Spinner";

import "./AsistenteIA.css";

const PREGUNTAS_SUGERIDAS = [
  "¿Qué productos tienen poco stock?",
  "¿Cuáles son los productos más vendidos?",
  "¿Cuántos pedidos se registraron?",
  "¿Cuál es el importe total de los pedidos?",
  "Generá un resumen general del negocio."
];

export default function AsistenteIA() {

  const [pregunta, setPregunta] = useState("");
  const [mensajes, setMensajes] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  const solicitudEnCurso = useRef(false);

  async function enviarConsulta(texto) {

    const consulta = texto.trim();

    if (
      !consulta ||
      consulta.length > 500 ||
      solicitudEnCurso.current
    ) {
      return;
    }

    solicitudEnCurso.current = true;

    setError("");
    setCargando(true);
    setPregunta("");

    setMensajes(anterior => [
      ...anterior,
      {
        rol: "usuario",
        texto: consulta
      }
    ]);

    try {

      const respuesta = await consultarAgente(consulta);

        // const respuesta =
        // "Respuesta simulada de prueba: hay productos que requieren reposición.";

      setMensajes(anterior => [
        ...anterior,
        {
          rol: "asistente",
          texto: respuesta
        }
      ]);

    } catch (err) {

      setError(
        err.message ||
        "No se pudo obtener una respuesta."
      );

    } finally {

      solicitudEnCurso.current = false;
      setCargando(false);
    }
  }

  function handleSubmit(evento) {

    evento.preventDefault();

    enviarConsulta(pregunta);
  }

  function limpiarChat() {

    if (solicitudEnCurso.current) return;

    setMensajes([]);
    setPregunta("");
    setError("");
  }

  return (

    <section className="card asistente-ia">

      <div className="asistente-ia-header">

        <div>
          <h2>Asistente inteligente</h2>

          <p>
            Consultá información sobre productos,
            stock y pedidos.
          </p>
        </div>

        <button
          type="button"
          className="btn"
          onClick={limpiarChat}
          disabled={cargando}
        >
          Limpiar
        </button>

      </div>

      <div
        className="asistente-ia-chat"
        role="log"
        aria-live="polite"
      >

        <div className="ia-mensaje ia-mensaje-asistente">

          <strong>Asistente FyD</strong>

          <p>
            ¡Hola! Soy tu asistente administrativo.
            ¿En qué puedo ayudarte?
          </p>

        </div>

        {mensajes.map((mensaje, index) => (

          <div
            key={index}
            className={`ia-mensaje ia-mensaje-${mensaje.rol}`}
          >

            <strong>
              {mensaje.rol === "usuario"
                ? "Vos"
                : "Asistente FyD"}
            </strong>

            <p>{mensaje.texto}</p>

          </div>

        ))}

        {cargando && (

          <div className="ia-cargando">

            <Spinner />

            <span>
              Analizando información...
            </span>

          </div>

        )}

      </div>

      {mensajes.length === 0 && (

        <div className="ia-sugerencias">

          <p>Consultas sugeridas:</p>

          {PREGUNTAS_SUGERIDAS.map(texto => (

            <button
              key={texto}
              type="button"
              className="ia-sugerencia"
              disabled={cargando}
              onClick={() => enviarConsulta(texto)}
            >
              {texto}
            </button>

          ))}

        </div>

      )}

      {error && (

        <div
          className="alert alert-error"
          role="alert"
        >
          {error}
        </div>

      )}

      <form onSubmit={handleSubmit}>

        <div className="field">

          <label htmlFor="pregunta-ia">
            Escribí tu consulta
          </label>

          <textarea
            id="pregunta-ia"
            value={pregunta}
            onChange={evento =>
              setPregunta(evento.target.value)
            }
            placeholder="¿Qué productos necesitan reposición?"
            rows={3}
            maxLength={500}
            disabled={cargando}
          />

        </div>

        <button
          type="submit"
          className="btn btn-primary btn-block"
          disabled={cargando || !pregunta.trim()}
        >

          {cargando
            ? "Consultando..."
            : "Consultar al asistente"}

        </button>

      </form>

      <small className="ia-aviso">

        Las respuestas son generadas por IA.
        Verificá los datos antes de tomar decisiones.
        Cada consulta es independiente.

      </small>

    </section>
  );
}
