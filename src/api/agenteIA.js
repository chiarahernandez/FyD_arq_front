
import axios from "axios";

import {
  getToken,
  isTokenExpired,
  setToken
} from "./client";

const IA_BASE_URL =
  import.meta.env.VITE_IA_BASE_URL ||
  "http://localhost:3010";

const agenteClient = axios.create({
  baseURL: IA_BASE_URL,
  timeout: 75000,
  headers: {
    "Content-Type": "application/json"
  }
});

function expirarSesion() {
  setToken(null);

  window.dispatchEvent(
    new CustomEvent("auth:unauthorized")
  );

  throw new Error(
    "Tu sesión expiró. Volvé a iniciar sesión."
  );
}

export async function consultarAgente(pregunta) {

  const token = getToken();

  if (!token || isTokenExpired(token)) {
    expirarSesion();
  }

  try {

    const { data } = await agenteClient.post(
      "/agente/consultar",
      { pregunta },
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    return data.respuesta;

  } catch (error) {

    if (error.response?.status === 401) {
      expirarSesion();
    }

    if (error.response?.status === 403) {
      throw new Error(
        "No tenés permisos de administrador."
      );
    }

    if (
      error.code === "ECONNABORTED" ||
      !error.response
    ) {
      throw new Error(
        "No se pudo conectar con el asistente."
      );
    }

    throw new Error(
      error.response?.data?.error ||
      "No se pudo realizar la consulta."
    );
  }
}
