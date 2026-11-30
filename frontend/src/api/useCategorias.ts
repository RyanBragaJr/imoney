import { useEffect, useState } from "react";

import { requisitar } from "./cliente";
import type { Categoria } from "./tipos";

/** Carrega as categorias da pessoa logada uma vez, para filtros e formulários. */
export function useCategorias() {
  const [categorias, setCategorias] = useState<Categoria[]>([]);

  useEffect(() => {
    let ativo = true;
    requisitar<Categoria[]>("/categorias")
      .then((lista) => {
        if (ativo) setCategorias(lista);
      })
      .catch(() => {
        /* sem categorias o filtro só fica vazio; a lista de transações mostra o erro */
      });
    return () => {
      ativo = false;
    };
  }, []);

  return categorias;
}
