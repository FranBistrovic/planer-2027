/**
 * Adresa baze za sinkronizaciju upisuje se pri izgradnji. Bez nje se sinkronizacija
 * nigdje ne nudi. Adresa nije tajna: bez prijave i ključa ne otvara ništa.
 */
export const SYNC_URL: string | undefined = import.meta.env.VITE_SYNC_URL || undefined
