const CREDITS_BALANCE_EVENT = 'pryv:credits-balance'

export type CreditsBalanceUpdate = {
  address: string
  balanceMicrousd: number | null
}

export function publishCreditsBalance(address: string, balanceMicrousd: number | null) {
  if (typeof window === 'undefined' || !address) return
  window.dispatchEvent(
    new CustomEvent<CreditsBalanceUpdate>(CREDITS_BALANCE_EVENT, {
      detail: {address: address.toLowerCase(), balanceMicrousd},
    }),
  )
}

export function subscribeCreditsBalance(
  address: string,
  onUpdate: (balanceMicrousd: number | null) => void,
) {
  if (typeof window === 'undefined' || !address) return () => {}
  const normalized = address.toLowerCase()
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<CreditsBalanceUpdate>).detail
    if (!detail || detail.address !== normalized) return
    onUpdate(detail.balanceMicrousd)
  }
  window.addEventListener(CREDITS_BALANCE_EVENT, listener)
  return () => window.removeEventListener(CREDITS_BALANCE_EVENT, listener)
}
