import { randomUUID } from 'expo-crypto'
import { useRef } from 'react'

type Attempt = { fingerprint: string; key: string }

export function useAttemptKey() {
  const attempt = useRef<Attempt | null>(null)

  const getAttemptKey = (fingerprint: string) => {
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: randomUUID() }
    }
    return attempt.current.key
  }
  const clearAttemptKey = () => {
    attempt.current = null
  }

  return { getAttemptKey, clearAttemptKey }
}
