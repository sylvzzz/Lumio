import { useLang } from '@/hooks/useUser'

export const useLabel = () => {
  const lang = useLang()
  return (pt: string, en: string) => lang === 'pt' ? pt : en
}
