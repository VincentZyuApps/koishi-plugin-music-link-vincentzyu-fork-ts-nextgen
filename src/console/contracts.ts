import type { Manager } from '../lua/manager'
export type State = ReturnType<Manager['state']>
export interface Input {
  instance?: string
  action: string
  id?: string
  hash?: string
  value?: string
  tag?: string
}
export interface Reply {
  instances?: string[]
  state?: State
  message?: string
  image?: string
  status?: number
  local?: Awaited<ReturnType<Manager['inspect']>>
}
