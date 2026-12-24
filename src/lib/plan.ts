// Journey search from the page: hands the work to the planner worker.
// The worker is built into the page's own script (inline). As a separate file, its name changes
// with an update and the old file is deleted, so a page still open, or opened from the service
// worker's cache, couldn't start it and every search failed until a reload.
import PlannerWorker from '../planner.worker.ts?worker&inline';
import type { PlanRequest, PlanResponse } from '../planner.worker.ts';
import type { Journey } from './timetable.ts';

let worker: Worker | undefined;
let nextId = 0;
const pending = new Map<number, { resolve: (j: Journey[]) => void; reject: (e: Error) => void }>();

function getWorker(): Worker {
  if (!worker) {
    worker = new PlannerWorker();
    worker.onmessage = (e: MessageEvent<PlanResponse>) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      if ('error' in e.data) p.reject(new Error(e.data.error));
      else p.resolve(e.data.journeys);
    };
    worker.onerror = (e) => {
      for (const p of pending.values()) p.reject(new Error(e.message || 'Journey search failed'));
      pending.clear();
      worker = undefined;
    };
  }
  return worker;
}

/** Journeys between two places, each given as the CRS codes of its stations. */
export function planJourneysInBackground(date: string, from: string[], to: string[]): Promise<Journey[]> {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ id, date, from, to } satisfies PlanRequest);
  });
}
