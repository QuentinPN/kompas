export type GuideStatus = 'gp' | 'certified' | 'public' | 'draft'

export type Pos = { x: number; y: number }

export type GuideSummary = {
  id: number
  name: string
  status: GuideStatus
  lang: string
  gameType: string
  descriptionHtml: string
  nodeImage: string | null
  likes: number
  dislikes: number
  downloads: number
  updatedAt: string
  author: string | null
}

export type GuideStep = {
  id: number
  name: string | null
  map: string | null
  x: number | null
  y: number | null
  html: string
}

export type Guide = Omit<GuideSummary, 'downloads'> & { steps: GuideStep[] }

export type AlmanaxOffering = { name: string; quantity: number; imageUrl: string | null }

export type AlmanaxDay = {
  date: string
  bonusName: string
  bonusHtml: string
  offering: AlmanaxOffering[]
  npcName: string | null
}

export type TabRef = { windowLabel: string; tabId: string }
