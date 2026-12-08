/** What the app reports while a long call runs: the share done and the step it is on. */
export interface RPCProgress {
  fraction: number | null
  step: string | null
}

export interface RPCOptions {
  /** Hears each progress report; every report also restarts the call's timeout. */
  onProgress?: (progress: RPCProgress) => void
}

export type PendingRequest = {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
  /** Restarts the timeout and passes a progress report on, for calls the app reports on. */
  progress?: (progress: RPCProgress) => void
}

/** The media type a client asks `/rpc` for to hear a call's progress as lines of JSON. */
export const RPC_PROGRESS_STREAM = 'application/x-ndjson'
