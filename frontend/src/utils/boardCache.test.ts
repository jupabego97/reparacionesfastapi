import { describe, expect, it } from 'vitest';
import type { TarjetaBoardItem, TarjetasBoardResponse } from '../api/client';
import {
  applyCardPatch,
  markLocalCardUpdate,
  wasRecentLocalCardUpdate,
  type BoardInfiniteData,
} from './boardCache';

function card(partial: Partial<TarjetaBoardItem> & { id: number; columna: string }): TarjetaBoardItem {
  return {
    nombre_propietario: 'Cliente',
    problema: 'Pantalla',
    whatsapp: '',
    fecha_inicio: null,
    fecha_limite: null,
    tiene_cargador: 'si',
    fecha_diagnosticada: null,
    fecha_para_entregar: null,
    fecha_entregada: null,
    imagen_url: null,
    prioridad: 'media',
    posicion: 0,
    asignado_a: null,
    asignado_nombre: null,
    tags: [],
    subtasks_total: 0,
    subtasks_done: 0,
    comments_count: 0,
    dias_en_columna: 0,
    ...partial,
  };
}

function board(tarjetas: TarjetaBoardItem[], totals: Record<string, number>): BoardInfiniteData {
  const page: TarjetasBoardResponse = {
    tarjetas,
    pagination: { page: 1, per_page: 50, total: tarjetas.length, pages: 1, has_next: false, has_prev: false },
    column_totals: totals,
  };
  return { pages: [page], pageParams: [undefined] };
}

describe('applyCardPatch', () => {
  it('moves a card between columns and updates totals immediately', () => {
    const moved = card({ id: 1, columna: 'ingresado' });
    const data = board(
      [moved, card({ id: 2, columna: 'ingresado' })],
      { ingresado: 2, diagnosticada: 0 },
    );

    const next = applyCardPatch(data, { ...moved, columna: 'diagnosticada', dias_en_columna: 0 });
    expect(next?.pages[0].tarjetas.find(t => t.id === 1)?.columna).toBe('diagnosticada');
    expect(next?.pages[0].column_totals).toEqual({ ingresado: 1, diagnosticada: 1 });
  });

  it('removes a card that no longer matches the estado filter', () => {
    const moved = card({ id: 1, columna: 'ingresado' });
    const data = board([moved], { ingresado: 1, diagnosticada: 0 });
    const filters = { search: '', estado: 'ingresado', prioridad: '', asignado_a: '', cargador: '', tag: '' };

    const next = applyCardPatch(data, { ...moved, columna: 'diagnosticada' }, filters);
    expect(next?.pages[0].tarjetas.find(t => t.id === 1)).toBeUndefined();
    expect(next?.pages[0].column_totals?.ingresado).toBe(0);
  });
});

describe('local card updates', () => {
  it('tracks a recent local update window', () => {
    markLocalCardUpdate(99);
    expect(wasRecentLocalCardUpdate(99)).toBe(true);
    expect(wasRecentLocalCardUpdate(100)).toBe(false);
  });
});

it('retira las eliminadas incluso si llegan como actualización', () => {
  const item = card({id:42,columna:'ingresado'})
  const page = {tarjetas:[item],column_totals:{ingresado:1}} as TarjetasBoardResponse
  const data = applyCardPatch({pages:[page],pageParams:[undefined]}, {...item,eliminado:true})
  expect(data?.pages[0].tarjetas).toHaveLength(0)
  expect(data?.pages[0].column_totals?.ingresado).toBe(0)
})

it('mantiene independientes las vistas y excluye entregadas de pendientes', async () => {
  const {QueryClient} = await import('@tanstack/react-query')
  const {patchBoards} = await import('./boardCache')
  const {cardMatchesOperationalView} = await import('./operationalViews')
  const qc = new QueryClient()
  const all = ['tarjetas-board','','','','','','']
  const low = ['tarjetas-board','','','baja','','','']
  const item = card({id:2,columna:'listos',prioridad:'alta',fecha_limite:'2026-12-12'})
  for(const key of [all,low]) qc.setQueryData(key,{pages:[{tarjetas:[]}],pageParams:[undefined]})
  patchBoards(qc,(data,filters)=>applyCardPatch(data,item,filters))
  expect(qc.getQueryData<BoardInfiniteData>(all)?.pages[0].tarjetas).toHaveLength(1)
  expect(qc.getQueryData<BoardInfiniteData>(low)?.pages[0].tarjetas).toHaveLength(0)
  expect(cardMatchesOperationalView(item,'due_today',new Date('2026-12-12T12:00:00Z'))).toBe(false)
})
