// Gemerkter Stand auf /start. Ohne Konto unter "guest"; mit dem Konto zieht er um.
export const GUEST_KEY = 'ft_start_guest'
export const progressKey = (userId?: string | null) => (userId ? `ft_start_${userId}` : GUEST_KEY)
