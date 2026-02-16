'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent, AIAgentResponse } from '@/lib/aiAgent'
import parseLLMJson from '@/lib/jsonParser'
import { cn } from '@/lib/utils'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  RiMailLine,
  RiMailOpenLine,
  RiDashboardLine,
  RiChat3Line,
  RiSendPlaneFill,
  RiSearchLine,
  RiFilterLine,
  RiCheckboxCircleLine,
  RiAlertLine,
  RiCloseLine,
  RiArrowRightSLine,
  RiRefreshLine,
  RiInboxLine,
  RiTimeLine,
  RiLoader4Line,
} from 'react-icons/ri'

// ---- Constants ----
const AGENT_ID = '6992ebd92d0876188fd53b4a'

// ---- Types ----
interface Email {
  sender: string
  senderEmail: string
  subject: string
  summary: string
  category: string
  actionItems: string[]
  date: string
  importance: string
  snippet: string
}

interface AgentData {
  message?: string
  emails?: Email[]
  totalAnalyzed?: number
  categoryBreakdown?: Record<string, number>
}

interface ChatMessage {
  id: string
  role: 'user' | 'agent'
  content: string
  emails?: Email[]
  totalAnalyzed?: number
  categoryBreakdown?: Record<string, number>
  timestamp: string
}

// ---- Category colors ----
const CATEGORY_COLORS: Record<string, string> = {
  Work: 'bg-blue-100 text-blue-800 border-blue-200',
  Finance: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Newsletters: 'bg-purple-100 text-purple-800 border-purple-200',
  Personal: 'bg-rose-100 text-rose-800 border-rose-200',
  Social: 'bg-teal-100 text-teal-800 border-teal-200',
  Promotions: 'bg-orange-100 text-orange-800 border-orange-200',
  Updates: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  Other: 'bg-gray-100 text-gray-800 border-gray-200',
}

const IMPORTANCE_COLORS: Record<string, string> = {
  high: 'text-red-600',
  medium: 'text-amber-600',
  low: 'text-green-600',
}

// ---- Sample data ----
const SAMPLE_EMAILS: Email[] = [
  {
    sender: 'Sarah Mitchell',
    senderEmail: 'sarah.mitchell@company.com',
    subject: 'Q4 Revenue Report - Action Required',
    summary: 'Sarah shared the Q4 revenue report highlighting a 12% YoY growth. She needs your sign-off on the projections by Friday.',
    category: 'Work',
    actionItems: ['Review Q4 projections', 'Sign off by Friday EOD', 'Forward to CFO after approval'],
    date: '2026-02-16',
    importance: 'high',
    snippet: 'Hi, please find the attached Q4 revenue report. We saw a 12% year-over-year growth which exceeded...',
  },
  {
    sender: 'Chase Bank',
    senderEmail: 'alerts@chase.com',
    subject: 'Monthly Statement Ready',
    summary: 'Your January statement is now available. Total spending was $3,240 with unusual activity flagged on your debit card.',
    category: 'Finance',
    actionItems: ['Review statement for accuracy', 'Check flagged transaction on Jan 23'],
    date: '2026-02-15',
    importance: 'medium',
    snippet: 'Your monthly statement for January 2026 is now available. Log in to review your transactions...',
  },
  {
    sender: 'Morning Brew',
    senderEmail: 'newsletter@morningbrew.com',
    subject: 'Tech Giants Report Record Earnings',
    summary: 'This week\'s newsletter covers record earnings from major tech companies and a deep dive into AI market trends.',
    category: 'Newsletters',
    actionItems: [],
    date: '2026-02-15',
    importance: 'low',
    snippet: 'Good morning! Here\'s your daily dose of business news. Tech giants reported record earnings this quarter...',
  },
  {
    sender: 'David Chen',
    senderEmail: 'david.chen@personal.com',
    subject: 'Birthday Party This Saturday!',
    summary: 'David is hosting a birthday gathering this Saturday at 7pm at Bella Vista Restaurant. RSVP requested.',
    category: 'Personal',
    actionItems: ['RSVP to David by Thursday', 'Pick up a gift'],
    date: '2026-02-14',
    importance: 'medium',
    snippet: 'Hey! Just a reminder about my birthday party this Saturday at Bella Vista. Hope you can make it...',
  },
  {
    sender: 'LinkedIn',
    senderEmail: 'notifications@linkedin.com',
    subject: '5 New Connection Requests',
    summary: 'You have 5 pending connection requests and 3 profile views this week.',
    category: 'Social',
    actionItems: ['Review connection requests'],
    date: '2026-02-14',
    importance: 'low',
    snippet: 'You have 5 new connection requests waiting for your response. See who wants to connect...',
  },
  {
    sender: 'Amazon',
    senderEmail: 'deals@amazon.com',
    subject: 'Flash Sale - Up to 60% Off Electronics',
    summary: 'Amazon is running a 48-hour flash sale on electronics with up to 60% off select items.',
    category: 'Promotions',
    actionItems: [],
    date: '2026-02-13',
    importance: 'low',
    snippet: 'Don\'t miss our biggest electronics sale of the month! Up to 60% off on select laptops, headphones...',
  },
]

const SAMPLE_CATEGORY_BREAKDOWN: Record<string, number> = {
  Work: 8,
  Finance: 3,
  Newsletters: 5,
  Personal: 4,
  Social: 2,
  Promotions: 6,
  Updates: 3,
  Other: 1,
}

// ---- Helpers ----
function parseAgentResponse(result: AIAgentResponse): AgentData {
  let agentData: AgentData = {}

  if (result.success && result.response) {
    const parsed = parseLLMJson(result.response)

    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      if (parsed.emails || parsed.message) {
        agentData = parsed as AgentData
      } else if (parsed.result && (parsed.result.emails || parsed.result.message)) {
        agentData = parsed.result as AgentData
      } else if (parsed.response?.result && (parsed.response.result.emails || parsed.response.result.message)) {
        agentData = parsed.response.result as AgentData
      }
    }

    if (!agentData.message && !agentData.emails) {
      const directResult = result.response?.result
      if (directResult && typeof directResult === 'object') {
        if (directResult.emails || directResult.message) {
          agentData = directResult as AgentData
        }
      }
    }

    if (!agentData.message && !agentData.emails) {
      const msg = result.response?.message
      if (typeof msg === 'string' && msg.length > 0) {
        agentData = { message: msg }
      }
    }
  }

  return agentData
}

function getInitials(name: string): string {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return name[0]?.toUpperCase() ?? '?'
}

function getCategoryColor(category: string): string {
  return CATEGORY_COLORS[category] ?? CATEGORY_COLORS['Other']
}

function getImportanceColor(importance: string): string {
  return IMPORTANCE_COLORS[importance?.toLowerCase()] ?? 'text-muted-foreground'
}

function getImportanceLabel(importance: string): string {
  const i = importance?.toLowerCase()
  if (i === 'high') return 'High Priority'
  if (i === 'medium') return 'Medium Priority'
  return 'Low Priority'
}

// ---- Markdown renderer ----
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

// ---- Skeleton Cards ----
function SkeletonEmailCard() {
  return (
    <Card className="border border-border/40 shadow-sm">
      <CardContent className="p-5">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-full bg-muted animate-shimmer flex-shrink-0" />
          <div className="flex-1 space-y-3">
            <div className="flex items-center gap-3">
              <div className="h-4 w-28 bg-muted rounded animate-shimmer" />
              <div className="h-5 w-16 bg-muted rounded-full animate-shimmer" />
            </div>
            <div className="h-4 w-3/4 bg-muted rounded animate-shimmer" />
            <div className="h-3 w-full bg-muted rounded animate-shimmer" />
            <div className="h-3 w-2/3 bg-muted rounded animate-shimmer" />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

// ---- Email Card ----
function EmailCard({
  email,
  onClick,
  isSelected,
}: {
  email: Email
  onClick: () => void
  isSelected: boolean
}) {
  const hasActionItems = Array.isArray(email?.actionItems) && email.actionItems.length > 0

  return (
    <Card
      className={cn(
        'border shadow-sm cursor-pointer transition-all duration-200 hover:shadow-md',
        isSelected ? 'border-primary ring-1 ring-primary/30 bg-primary/5' : 'border-border/40 hover:border-primary/40'
      )}
      onClick={onClick}
    >
      <CardContent className="p-5">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 font-serif font-semibold text-sm text-primary">
            {getInitials(email?.sender ?? '')}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className="font-semibold text-sm text-foreground truncate">
                {email?.sender ?? 'Unknown'}
              </span>
              <Badge variant="outline" className={cn('text-xs font-normal border', getCategoryColor(email?.category ?? ''))}>
                {email?.category ?? 'Other'}
              </Badge>
              {hasActionItems && (
                <span className="flex items-center gap-1 text-xs text-accent-foreground bg-accent/20 px-1.5 py-0.5 rounded">
                  <RiCheckboxCircleLine className="w-3 h-3" />
                  {email.actionItems.length}
                </span>
              )}
            </div>
            <h3 className="text-sm font-medium text-foreground truncate mb-1">
              {email?.subject ?? 'No subject'}
            </h3>
            <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
              {email?.summary ?? ''}
            </p>
            <div className="flex items-center gap-3 mt-2">
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <RiTimeLine className="w-3 h-3" />
                {email?.date ?? ''}
              </span>
              <span className={cn('flex items-center gap-1 text-xs font-medium', getImportanceColor(email?.importance ?? ''))}>
                <RiAlertLine className="w-3 h-3" />
                {getImportanceLabel(email?.importance ?? '')}
              </span>
            </div>
          </div>
          <RiArrowRightSLine className="w-5 h-5 text-muted-foreground flex-shrink-0 mt-1" />
        </div>
      </CardContent>
    </Card>
  )
}

// ---- Detail Panel ----
function DetailPanel({
  email,
  onClose,
}: {
  email: Email | null
  onClose: () => void
}) {
  if (!email) return null

  const actionItems = Array.isArray(email?.actionItems) ? email.actionItems : []

  return (
    <div className="fixed inset-y-0 right-0 w-full max-w-md bg-card border-l border-border shadow-2xl z-50 flex flex-col">
      <div className="flex items-center justify-between p-5 border-b border-border/40">
        <h2 className="font-serif font-semibold text-lg text-foreground">Email Details</h2>
        <Button variant="ghost" size="sm" onClick={onClose} className="h-8 w-8 p-0">
          <RiCloseLine className="w-5 h-5" />
        </Button>
      </div>
      <ScrollArea className="flex-1">
        <div className="p-5 space-y-5">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 font-serif font-semibold text-base text-primary">
              {getInitials(email?.sender ?? '')}
            </div>
            <div>
              <h3 className="font-semibold text-foreground">{email?.sender ?? 'Unknown'}</h3>
              <p className="text-sm text-muted-foreground">{email?.senderEmail ?? ''}</p>
              <div className="flex items-center gap-2 mt-1">
                <Badge variant="outline" className={cn('text-xs font-normal border', getCategoryColor(email?.category ?? ''))}>
                  {email?.category ?? 'Other'}
                </Badge>
                <span className={cn('text-xs font-medium', getImportanceColor(email?.importance ?? ''))}>
                  {getImportanceLabel(email?.importance ?? '')}
                </span>
              </div>
            </div>
          </div>

          <Separator className="bg-border/30" />

          <div>
            <h4 className="font-serif font-semibold text-sm text-foreground mb-1">Subject</h4>
            <p className="text-sm text-foreground">{email?.subject ?? ''}</p>
          </div>

          <div>
            <h4 className="font-serif font-semibold text-sm text-foreground mb-1">Date</h4>
            <p className="text-sm text-muted-foreground flex items-center gap-1.5">
              <RiTimeLine className="w-4 h-4" />
              {email?.date ?? 'Unknown'}
            </p>
          </div>

          <Separator className="bg-border/30" />

          <div>
            <h4 className="font-serif font-semibold text-sm text-foreground mb-2">AI Summary</h4>
            <div className="bg-secondary/50 rounded-lg p-4 text-sm text-foreground leading-relaxed">
              {renderMarkdown(email?.summary ?? '')}
            </div>
          </div>

          {actionItems.length > 0 && (
            <div>
              <h4 className="font-serif font-semibold text-sm text-foreground mb-2 flex items-center gap-1.5">
                <RiCheckboxCircleLine className="w-4 h-4 text-accent" />
                Action Items ({actionItems.length})
              </h4>
              <div className="space-y-2">
                {actionItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 bg-accent/10 rounded-lg p-3 text-sm text-foreground"
                  >
                    <span className="w-5 h-5 rounded-full bg-accent/20 flex items-center justify-center text-xs font-semibold text-accent flex-shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{item}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <Separator className="bg-border/30" />

          <div>
            <h4 className="font-serif font-semibold text-sm text-foreground mb-2">Original Snippet</h4>
            <div className="bg-muted/50 rounded-lg p-4 text-sm text-muted-foreground italic leading-relaxed border border-border/20">
              &ldquo;{email?.snippet ?? ''}&rdquo;
            </div>
          </div>
        </div>
      </ScrollArea>
    </div>
  )
}

// ---- Chat Mini Email Card ----
function MiniEmailCard({ email }: { email: Email }) {
  const hasActionItems = Array.isArray(email?.actionItems) && email.actionItems.length > 0

  return (
    <div className="bg-card rounded-lg border border-border/40 p-3 shadow-sm">
      <div className="flex items-center gap-2 mb-1">
        <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-xs font-semibold text-primary flex-shrink-0">
          {getInitials(email?.sender ?? '')}
        </div>
        <span className="text-xs font-medium text-foreground truncate">{email?.sender ?? 'Unknown'}</span>
        <Badge variant="outline" className={cn('text-xs px-1.5 py-0 font-normal border', getCategoryColor(email?.category ?? ''))}>
          {email?.category ?? ''}
        </Badge>
      </div>
      <p className="text-xs font-medium text-foreground mb-0.5 truncate">{email?.subject ?? ''}</p>
      <p className="text-xs text-muted-foreground line-clamp-2">{email?.summary ?? ''}</p>
      {hasActionItems && (
        <div className="flex items-center gap-1 mt-1.5 text-xs text-accent">
          <RiCheckboxCircleLine className="w-3 h-3" />
          <span>{email.actionItems.length} action item{email.actionItems.length > 1 ? 's' : ''}</span>
        </div>
      )}
    </div>
  )
}

// ---- Category Stats ----
function CategoryStats({ breakdown }: { breakdown: Record<string, number> }) {
  const entries = Object.entries(breakdown ?? {}).filter(([, v]) => typeof v === 'number' && v > 0)
  if (entries.length === 0) return null

  const total = entries.reduce((sum, [, v]) => sum + v, 0)

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {entries.map(([cat, count]) => (
        <div
          key={cat}
          className={cn('rounded-lg border p-3 text-center', getCategoryColor(cat))}
        >
          <div className="text-lg font-bold font-serif">{count}</div>
          <div className="text-xs font-medium">{cat}</div>
          <div className="text-xs opacity-70">{total > 0 ? Math.round((count / total) * 100) : 0}%</div>
        </div>
      ))}
    </div>
  )
}

// ---- Main Page ----
export default function Page() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'chat'>('dashboard')
  const [emails, setEmails] = useState<Email[]>([])
  const [totalAnalyzed, setTotalAnalyzed] = useState(0)
  const [categoryBreakdown, setCategoryBreakdown] = useState<Record<string, number>>({})
  const [agentMessage, setAgentMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedEmail, setSelectedEmail] = useState<Email | null>(null)
  const [showSampleData, setShowSampleData] = useState(false)
  const [hasAnalyzed, setHasAnalyzed] = useState(false)

  // Filters
  const [filterCategory, setFilterCategory] = useState('all')
  const [filterSender, setFilterSender] = useState('')
  const [filterDate, setFilterDate] = useState('')

  // Chat
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [chatInput, setChatInput] = useState('')
  const [chatLoading, setChatLoading] = useState(false)

  // Session
  const [sessionId, setSessionId] = useState('')
  const chatEndRef = useRef<HTMLDivElement>(null)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  useEffect(() => {
    setSessionId(crypto.randomUUID())
  }, [])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatMessages])

  // Determine which emails to display
  const displayEmails = showSampleData && !hasAnalyzed ? SAMPLE_EMAILS : emails
  const displayBreakdown = showSampleData && !hasAnalyzed ? SAMPLE_CATEGORY_BREAKDOWN : categoryBreakdown
  const displayTotal = showSampleData && !hasAnalyzed ? 32 : totalAnalyzed

  // Filter logic
  const filteredEmails = displayEmails.filter((email) => {
    if (filterCategory !== 'all' && email?.category !== filterCategory) return false
    if (filterSender && !(email?.sender ?? '').toLowerCase().includes(filterSender.toLowerCase()) && !(email?.senderEmail ?? '').toLowerCase().includes(filterSender.toLowerCase())) return false
    if (filterDate && email?.date && !email.date.includes(filterDate)) return false
    return true
  })

  // Analyze inbox
  const handleAnalyze = useCallback(async () => {
    setLoading(true)
    setError(null)
    setActiveAgentId(AGENT_ID)

    try {
      const result = await callAIAgent(
        'Analyze my inbox. Fetch recent emails and categorize them.',
        AGENT_ID,
        { session_id: sessionId }
      )

      const data = parseAgentResponse(result)

      const parsedEmails = Array.isArray(data?.emails) ? data.emails : []
      setEmails(parsedEmails)
      setTotalAnalyzed(typeof data?.totalAnalyzed === 'number' ? data.totalAnalyzed : parsedEmails.length)
      setCategoryBreakdown(data?.categoryBreakdown && typeof data.categoryBreakdown === 'object' ? data.categoryBreakdown : {})
      setAgentMessage(data?.message ?? '')
      setHasAnalyzed(true)

      if (!result.success) {
        setError(result.error ?? 'Failed to analyze inbox. Please try again.')
      }
    } catch (err) {
      setError('An unexpected error occurred. Please try again.')
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }, [sessionId])

  // Chat send
  const handleChatSend = useCallback(async () => {
    if (!chatInput.trim() || chatLoading) return

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: chatInput.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }
    setChatMessages((prev) => [...prev, userMsg])
    const message = chatInput.trim()
    setChatInput('')
    setChatLoading(true)
    setActiveAgentId(AGENT_ID)

    try {
      const result = await callAIAgent(message, AGENT_ID, { session_id: sessionId })
      const data = parseAgentResponse(result)

      const agentMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'agent',
        content: data?.message ?? 'I received your request but could not generate a detailed response.',
        emails: Array.isArray(data?.emails) ? data.emails : undefined,
        totalAnalyzed: typeof data?.totalAnalyzed === 'number' ? data.totalAnalyzed : undefined,
        categoryBreakdown: data?.categoryBreakdown && typeof data.categoryBreakdown === 'object' ? data.categoryBreakdown : undefined,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }
      setChatMessages((prev) => [...prev, agentMsg])
    } catch {
      const errorMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'agent',
        content: 'Sorry, something went wrong. Please try again.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }
      setChatMessages((prev) => [...prev, errorMsg])
    } finally {
      setChatLoading(false)
      setActiveAgentId(null)
    }
  }, [chatInput, chatLoading, sessionId])

  const handleSuggestedPrompt = (prompt: string) => {
    setChatInput(prompt)
  }

  return (
    <div className="h-screen flex bg-background font-serif">
      {/* Sidebar */}
      <aside className="w-64 flex-shrink-0 bg-card border-r border-border/40 flex flex-col hidden md:flex">
        <div className="p-6 border-b border-border/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
              <RiMailLine className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="font-serif font-bold text-lg text-foreground tracking-wide">Outlook</h1>
              <p className="text-xs text-muted-foreground">Email Analyzer</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-2">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={cn(
              'w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200',
              activeTab === 'dashboard'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            )}
          >
            <RiDashboardLine className="w-5 h-5" />
            Dashboard
          </button>
          <button
            onClick={() => setActiveTab('chat')}
            className={cn(
              'w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200',
              activeTab === 'chat'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            )}
          >
            <RiChat3Line className="w-5 h-5" />
            Chat
          </button>
        </nav>

        {/* Agent Status */}
        <div className="p-4 border-t border-border/30">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Agent Status</h3>
          <div className="flex items-center gap-2">
            <div className={cn('w-2 h-2 rounded-full', activeAgentId ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground/40')} />
            <span className="text-xs text-muted-foreground">Email Analyzer</span>
            {activeAgentId && (
              <RiLoader4Line className="w-3 h-3 text-primary animate-spin ml-auto" />
            )}
          </div>
          <p className="text-xs text-muted-foreground/60 mt-1 truncate" title={AGENT_ID}>
            ID: {AGENT_ID.slice(0, 12)}...
          </p>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="border-b border-border/40 bg-card px-6 py-4 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            {/* Mobile nav */}
            <div className="flex items-center gap-2 md:hidden">
              <button
                onClick={() => setActiveTab('dashboard')}
                className={cn('p-2 rounded-lg', activeTab === 'dashboard' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}
              >
                <RiDashboardLine className="w-5 h-5" />
              </button>
              <button
                onClick={() => setActiveTab('chat')}
                className={cn('p-2 rounded-lg', activeTab === 'chat' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}
              >
                <RiChat3Line className="w-5 h-5" />
              </button>
            </div>
            <h2 className="font-serif font-semibold text-lg text-foreground">
              {activeTab === 'dashboard' ? 'Email Dashboard' : 'Email Chat'}
            </h2>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground cursor-pointer">
                Sample Data
              </Label>
              <Switch
                id="sample-toggle"
                checked={showSampleData}
                onCheckedChange={setShowSampleData}
              />
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <div className="w-2 h-2 rounded-full bg-green-500" />
              Outlook Connected
            </div>
          </div>
        </header>

        {/* Tab Content */}
        {activeTab === 'dashboard' ? (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Filter Bar */}
            <div className="px-6 py-4 border-b border-border/30 bg-card/50 flex-shrink-0">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <RiFilterLine className="w-4 h-4 text-muted-foreground" />
                  <Select value={filterCategory} onValueChange={setFilterCategory}>
                    <SelectTrigger className="w-40 h-9 text-sm bg-background border-border/50">
                      <SelectValue placeholder="Category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Categories</SelectItem>
                      <SelectItem value="Work">Work</SelectItem>
                      <SelectItem value="Finance">Finance</SelectItem>
                      <SelectItem value="Newsletters">Newsletters</SelectItem>
                      <SelectItem value="Personal">Personal</SelectItem>
                      <SelectItem value="Social">Social</SelectItem>
                      <SelectItem value="Promotions">Promotions</SelectItem>
                      <SelectItem value="Updates">Updates</SelectItem>
                      <SelectItem value="Other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="relative">
                  <RiSearchLine className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Search sender..."
                    value={filterSender}
                    onChange={(e) => setFilterSender(e.target.value)}
                    className="pl-8 h-9 w-44 text-sm bg-background border-border/50"
                  />
                </div>

                <Input
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                  className="h-9 w-40 text-sm bg-background border-border/50"
                />

                <Button
                  onClick={handleAnalyze}
                  disabled={loading}
                  className="h-9 bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
                >
                  {loading ? (
                    <RiLoader4Line className="w-4 h-4 animate-spin mr-2" />
                  ) : (
                    <RiRefreshLine className="w-4 h-4 mr-2" />
                  )}
                  {loading ? 'Analyzing...' : 'Analyze Inbox'}
                </Button>
              </div>
            </div>

            {/* Dashboard Body */}
            <ScrollArea className="flex-1">
              <div className="p-6 space-y-6">
                {/* Error */}
                {error && (
                  <Card className="border-destructive/50 bg-destructive/5">
                    <CardContent className="p-4 flex items-center gap-3">
                      <RiAlertLine className="w-5 h-5 text-destructive flex-shrink-0" />
                      <p className="text-sm text-destructive">{error}</p>
                    </CardContent>
                  </Card>
                )}

                {/* Agent message */}
                {agentMessage && (
                  <Card className="border-border/40 shadow-sm bg-secondary/30">
                    <CardContent className="p-4">
                      <div className="flex items-start gap-3">
                        <RiMailOpenLine className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
                        <div className="text-sm text-foreground leading-relaxed">{renderMarkdown(agentMessage)}</div>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Stats bar */}
                {(displayTotal > 0 || Object.keys(displayBreakdown).length > 0) && (filteredEmails.length > 0 || showSampleData) && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-4">
                      <Card className="border-border/40 shadow-sm">
                        <CardContent className="p-4 flex items-center gap-3">
                          <RiInboxLine className="w-5 h-5 text-primary" />
                          <div>
                            <p className="text-2xl font-bold font-serif text-foreground">{displayTotal}</p>
                            <p className="text-xs text-muted-foreground">Emails Analyzed</p>
                          </div>
                        </CardContent>
                      </Card>
                      <Card className="border-border/40 shadow-sm">
                        <CardContent className="p-4 flex items-center gap-3">
                          <RiCheckboxCircleLine className="w-5 h-5 text-accent" />
                          <div>
                            <p className="text-2xl font-bold font-serif text-foreground">
                              {filteredEmails.reduce((sum, e) => sum + (Array.isArray(e?.actionItems) ? e.actionItems.length : 0), 0)}
                            </p>
                            <p className="text-xs text-muted-foreground">Action Items</p>
                          </div>
                        </CardContent>
                      </Card>
                      <Card className="border-border/40 shadow-sm">
                        <CardContent className="p-4 flex items-center gap-3">
                          <RiAlertLine className="w-5 h-5 text-red-500" />
                          <div>
                            <p className="text-2xl font-bold font-serif text-foreground">
                              {filteredEmails.filter((e) => e?.importance?.toLowerCase() === 'high').length}
                            </p>
                            <p className="text-xs text-muted-foreground">High Priority</p>
                          </div>
                        </CardContent>
                      </Card>
                    </div>

                    <CategoryStats breakdown={displayBreakdown} />
                  </div>
                )}

                {/* Loading state */}
                {loading && (
                  <div className="space-y-3">
                    {[1, 2, 3, 4, 5, 6].map((i) => (
                      <SkeletonEmailCard key={i} />
                    ))}
                  </div>
                )}

                {/* Email list */}
                {!loading && filteredEmails.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-serif font-semibold text-foreground">
                        {filterCategory !== 'all' ? filterCategory : 'All'} Emails
                        <span className="text-muted-foreground font-normal ml-2">({filteredEmails.length})</span>
                      </h3>
                    </div>
                    {filteredEmails.map((email, idx) => (
                      <EmailCard
                        key={`${email?.senderEmail ?? ''}-${email?.subject ?? ''}-${idx}`}
                        email={email}
                        onClick={() => setSelectedEmail(email)}
                        isSelected={selectedEmail === email}
                      />
                    ))}
                  </div>
                )}

                {/* Empty state */}
                {!loading && filteredEmails.length === 0 && !showSampleData && (
                  <div className="flex flex-col items-center justify-center py-20 text-center">
                    <div className="w-20 h-20 rounded-full bg-secondary/60 flex items-center justify-center mb-6">
                      <RiInboxLine className="w-10 h-10 text-muted-foreground/50" />
                    </div>
                    <h3 className="font-serif font-semibold text-xl text-foreground mb-2">Your Inbox Awaits</h3>
                    <p className="text-sm text-muted-foreground max-w-sm leading-relaxed mb-6">
                      Click &ldquo;Analyze Inbox&rdquo; above to fetch and categorize your recent Outlook emails with AI-powered insights.
                    </p>
                    <Button onClick={handleAnalyze} disabled={loading} className="bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm">
                      <RiRefreshLine className="w-4 h-4 mr-2" />
                      Analyze Inbox
                    </Button>
                  </div>
                )}

                {/* Filtered empty state (has data but filters hide everything) */}
                {!loading && filteredEmails.length === 0 && displayEmails.length > 0 && (
                  <div className="flex flex-col items-center justify-center py-16 text-center">
                    <RiSearchLine className="w-10 h-10 text-muted-foreground/40 mb-4" />
                    <h3 className="font-serif font-semibold text-foreground mb-1">No matching emails</h3>
                    <p className="text-sm text-muted-foreground">Try adjusting your filters to see more results.</p>
                  </div>
                )}
              </div>
            </ScrollArea>
          </div>
        ) : (
          /* Chat Tab */
          <div className="flex-1 flex flex-col overflow-hidden">
            <ScrollArea className="flex-1">
              <div className="p-6 space-y-4 min-h-full">
                {chatMessages.length === 0 && (
                  <div className="flex flex-col items-center justify-center py-20 text-center">
                    <div className="w-16 h-16 rounded-full bg-secondary/60 flex items-center justify-center mb-5">
                      <RiChat3Line className="w-8 h-8 text-muted-foreground/50" />
                    </div>
                    <h3 className="font-serif font-semibold text-xl text-foreground mb-2">Chat with your Email Assistant</h3>
                    <p className="text-sm text-muted-foreground max-w-md leading-relaxed mb-6">
                      Ask questions about your Outlook inbox. The AI will fetch, analyze, and summarize emails for you.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {['Summarize today\'s emails', 'Any action items this week?', 'Show my high priority emails'].map((prompt) => (
                        <button
                          key={prompt}
                          onClick={() => handleSuggestedPrompt(prompt)}
                          className="px-4 py-2 rounded-full bg-secondary text-sm text-secondary-foreground hover:bg-secondary/80 transition-colors border border-border/30"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn('flex', msg.role === 'user' ? 'justify-end' : 'justify-start')}
                  >
                    <div
                      className={cn(
                        'max-w-lg rounded-lg px-4 py-3 shadow-sm',
                        msg.role === 'user'
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-card border border-border/40'
                      )}
                    >
                      <div className="text-sm leading-relaxed">
                        {msg.role === 'agent' ? renderMarkdown(msg.content) : msg.content}
                      </div>

                      {/* Inline email cards in chat */}
                      {msg.role === 'agent' && Array.isArray(msg.emails) && msg.emails.length > 0 && (
                        <div className="mt-3 space-y-2">
                          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            {msg.emails.length} Email{msg.emails.length > 1 ? 's' : ''} Found
                          </p>
                          {msg.emails.map((email, idx) => (
                            <MiniEmailCard key={idx} email={email} />
                          ))}
                        </div>
                      )}

                      {/* Category breakdown in chat */}
                      {msg.role === 'agent' && msg.categoryBreakdown && Object.keys(msg.categoryBreakdown).length > 0 && (
                        <div className="mt-3">
                          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Category Breakdown</p>
                          <div className="flex flex-wrap gap-1.5">
                            {Object.entries(msg.categoryBreakdown).filter(([, v]) => typeof v === 'number' && v > 0).map(([cat, count]) => (
                              <Badge key={cat} variant="outline" className={cn('text-xs font-normal border', getCategoryColor(cat))}>
                                {cat}: {count}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}

                      <p className={cn('text-xs mt-2', msg.role === 'user' ? 'text-primary-foreground/60' : 'text-muted-foreground')}>
                        {msg.timestamp}
                      </p>
                    </div>
                  </div>
                ))}

                {chatLoading && (
                  <div className="flex justify-start">
                    <div className="bg-card border border-border/40 rounded-lg px-4 py-3 shadow-sm">
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <RiLoader4Line className="w-4 h-4 animate-spin" />
                        Analyzing your emails...
                      </div>
                    </div>
                  </div>
                )}

                <div ref={chatEndRef} />
              </div>
            </ScrollArea>

            {/* Chat Input */}
            <div className="border-t border-border/40 bg-card p-4 flex-shrink-0">
              {chatMessages.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  {['Summarize today\'s emails', 'Any action items this week?', 'Show high priority emails'].map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => handleSuggestedPrompt(prompt)}
                      className="px-3 py-1 rounded-full bg-secondary/70 text-xs text-secondary-foreground hover:bg-secondary transition-colors border border-border/20"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-3">
                <Input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleChatSend() } }}
                  placeholder="Ask about your emails..."
                  className="flex-1 h-10 bg-background border-border/50"
                  disabled={chatLoading}
                />
                <Button
                  onClick={handleChatSend}
                  disabled={chatLoading || !chatInput.trim()}
                  className="h-10 w-10 p-0 bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
                >
                  {chatLoading ? (
                    <RiLoader4Line className="w-5 h-5 animate-spin" />
                  ) : (
                    <RiSendPlaneFill className="w-5 h-5" />
                  )}
                </Button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Detail Slide-over */}
      {selectedEmail && (
        <>
          <div
            className="fixed inset-0 bg-black/20 z-40"
            onClick={() => setSelectedEmail(null)}
          />
          <DetailPanel email={selectedEmail} onClose={() => setSelectedEmail(null)} />
        </>
      )}
    </div>
  )
}
