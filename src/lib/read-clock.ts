import 'server-only'
import { connection } from 'next/server'

/** The server's time for the request being drawn (v163, the top bar's Live line). Only on a real request. */
export async function readClock(): Promise<number> {
  await connection()
  return Date.now()
}
