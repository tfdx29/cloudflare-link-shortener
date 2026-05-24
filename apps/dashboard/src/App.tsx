import * as React from "react"
import { useState, useEffect } from "react"
import { api } from "./lib/api"
import type { LinkItem, AnalyticsData } from "./lib/api"
import { useTheme } from "@/components/theme-provider"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@workspace/ui/components/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger, DialogFooter } from "@workspace/ui/components/dialog"
import { 
  ResponsiveContainer, 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  Tooltip, 
  BarChart, 
  Bar, 
  Cell
} from "recharts"
import { Link2, Trash2, Copy, Check, BarChart2, Plus, Sun, Moon, ExternalLink, RefreshCw } from "lucide-react"

// Fetch base URL for showing shorten link
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8787';

export function App() {
  const { theme, setTheme } = useTheme()
  const [linksList, setLinksList] = useState<LinkItem[]>([])
  const [selectedLink, setSelectedLink] = useState<LinkItem | null>(null)
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null)
  
  // Keep ref in sync with selectedLink state to prevent dependency loop in fetchLinks
  const selectedLinkRef = React.useRef<LinkItem | null>(null)
  
  useEffect(() => {
    selectedLinkRef.current = selectedLink
  }, [selectedLink])
  
  // Loading and Error states
  const [loadingLinks, setLoadingLinks] = useState(true)
  const [loadingAnalytics, setLoadingAnalytics] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [analyticsError, setAnalyticsError] = useState<string | null>(null)

  // Copy state mapping slug -> boolean
  const [copiedSlugs, setCopiedSlugs] = useState<Record<string, boolean>>({})

  // Form states for creating new link
  const [createOpen, setCreateOpen] = useState(false)
  const [newSlug, setNewSlug] = useState("")
  const [newUrl, setNewUrl] = useState("")
  const [newTitle, setNewTitle] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Fetch all links
  const fetchLinks = React.useCallback(async (selectFirst = false) => {
    try {
      setLoadingLinks(true)
      setErrorMsg(null)
      const data = await api.getLinks()
      setLinksList(data)
      
      const currentSelected = selectedLinkRef.current
      if (data.length > 0) {
        if (selectFirst || !currentSelected) {
          setSelectedLink(data[0])
        } else {
          // Keep current selected link updated if it still exists
          const exists = data.find(l => l.id === currentSelected.id)
          if (exists) {
            setSelectedLink(exists)
          } else {
            setSelectedLink(data[0])
          }
        }
      } else {
        setSelectedLink(null)
        setAnalytics(null)
      }
    } catch (e) {
      setErrorMsg((e as Error).message || "Failed to load links.")
    } finally {
      setLoadingLinks(false)
    }
  }, []) // Decoupled from selectedLink to prevent loop

  // Fetch analytics for a selected link
  const fetchAnalytics = React.useCallback(async (slug: string) => {
    try {
      setLoadingAnalytics(true)
      setAnalyticsError(null)
      const data = await api.getAnalytics(slug)
      setAnalytics(data)
    } catch (e) {
      setAnalyticsError((e as Error).message || "Failed to load analytics.")
      setAnalytics(null)
    } finally {
      setLoadingAnalytics(false)
    }
  }, [])

  // Initial load
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchLinks(true)
    }, 0)
    return () => clearTimeout(timer)
  }, [fetchLinks])

  // Refetch analytics when selected link changes
  useEffect(() => {
    if (selectedLink) {
      const timer = setTimeout(() => {
        fetchAnalytics(selectedLink.id)
      }, 0)
      return () => clearTimeout(timer)
    }
  }, [selectedLink, fetchAnalytics])

  // Handle URL Copying
  const handleCopy = (slug: string) => {
    const fullUrl = `${API_URL}/${slug}`
    navigator.clipboard.writeText(fullUrl).then(() => {
      setCopiedSlugs(prev => ({ ...prev, [slug]: true }))
      setTimeout(() => {
        setCopiedSlugs(prev => ({ ...prev, [slug]: false }))
      }, 2000)
    })
  }

  // Create link
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newSlug || !newUrl || !newTitle) {
      setFormError("All fields are required.")
      return
    }

    try {
      setSubmitting(true)
      setFormError(null)
      await api.createLink({
        slug: newSlug.trim(),
        destinationUrl: newUrl.trim(),
        title: newTitle.trim()
      })
      
      // Reset form
      setNewSlug("")
      setNewUrl("")
      setNewTitle("")
      setCreateOpen(false)
      
      // Refresh list
      await fetchLinks()
    } catch (e) {
      setFormError((e as Error).message || "Failed to create short link.")
    } finally {
      setSubmitting(false)
    }
  }

  // Delete link
  const handleDelete = async (slug: string, e: React.MouseEvent) => {
    e.stopPropagation() // Prevent row selection
    if (!confirm(`Are you sure you want to delete /${slug}?`)) {
      return
    }

    try {
      await api.deleteLink(slug)
      if (selectedLink?.id === slug) {
        setSelectedLink(null)
        setAnalytics(null)
      }
      await fetchLinks()
    } catch (e) {
      alert((e as Error).message || "Failed to delete link.")
    }
  }

  const toggleTheme = () => {
    setTheme(theme === "dark" ? "light" : "dark")
  }

  return (
    <div className="min-h-screen bg-background text-foreground font-sans antialiased border-t-2 border-primary">
      {/* 1. Header */}
      <header className="border-b border-border py-4 px-6 md:px-8 flex justify-between items-center">
        <div className="flex items-center gap-2">
          <Link2 className="h-5 w-5 text-primary" />
          <h1 className="text-base font-semibold tracking-tight uppercase">LinkEdge</h1>
          <span className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded font-mono uppercase">
            Cloudflare D1 & KV
          </span>
        </div>
        
        <div className="flex items-center gap-4">
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={toggleTheme} 
            className="rounded-none border border-border h-8 w-8 hover:bg-muted"
            title="Toggle theme (Press 'D' key)"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>
      </header>

      {/* 2. Main Content Grid */}
      <main className="max-w-7xl mx-auto p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Section: Link Management (8 cols on lg) */}
        <section className="lg:col-span-7 flex flex-col gap-6">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-lg font-medium tracking-tight">Active Links</h2>
              <p className="text-xs text-muted-foreground">Manage your shortened URLs and redirect rules</p>
            </div>

            {/* Create Modal Trigger */}
            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="rounded-none gap-1.5 text-xs">
                  <Plus className="h-3.5 w-3.5" /> Create Link
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md rounded-none border border-border bg-background">
                <DialogHeader>
                  <DialogTitle className="text-sm font-semibold tracking-tight uppercase">Create Short Link</DialogTitle>
                  <DialogDescription className="text-xs">
                    Define a custom URL slug mapping to your destination target.
                  </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleCreate} className="space-y-4 py-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">Title / Label</label>
                    <Input 
                      placeholder="e.g. Google Docs Project Report" 
                      value={newTitle}
                      onChange={e => setNewTitle(e.target.value)}
                      className="rounded-none border-border"
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">Custom Slug</label>
                    <div className="flex items-center">
                      <div className="bg-muted border border-r-0 border-border text-xs px-2.5 h-9 flex items-center select-none font-mono text-muted-foreground">
                        {API_URL.replace(/^https?:\/\//, '')}/
                      </div>
                      <Input 
                        placeholder="test-link" 
                        value={newSlug}
                        onChange={e => setNewSlug(e.target.value)}
                        className="rounded-none border-border"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">Destination URL</label>
                    <Input 
                      type="url"
                      placeholder="https://docs.google.com/..." 
                      value={newUrl}
                      onChange={e => setNewUrl(e.target.value)}
                      className="rounded-none border-border"
                      required
                    />
                  </div>

                  {formError && (
                    <p className="text-xs text-destructive bg-destructive/10 p-2 border border-destructive/20">{formError}</p>
                  )}

                  <DialogFooter className="pt-2">
                    <Button 
                      type="button" 
                      variant="outline" 
                      size="sm" 
                      className="rounded-none text-xs"
                      onClick={() => setCreateOpen(false)}
                      disabled={submitting}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" size="sm" className="rounded-none text-xs" disabled={submitting}>
                      {submitting ? "Creating..." : "Create"}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          {/* Links Table */}
          <Card className="rounded-none border-border shadow-none">
            <CardContent className="p-0">
              {loadingLinks ? (
                <div className="h-64 flex flex-col justify-center items-center gap-2">
                  <RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">Loading active links...</p>
                </div>
              ) : errorMsg ? (
                <div className="h-64 flex flex-col justify-center items-center p-4 text-center">
                  <p className="text-xs text-destructive mb-2 font-mono">{errorMsg}</p>
                  <Button variant="outline" size="sm" className="rounded-none" onClick={() => fetchLinks()}>
                    Retry Connection
                  </Button>
                </div>
              ) : linksList.length === 0 ? (
                <div className="h-64 flex flex-col justify-center items-center text-center p-6">
                  <Link2 className="h-8 w-8 text-muted-foreground/30 mb-2" />
                  <p className="text-xs font-medium">No links created yet</p>
                  <p className="text-xs text-muted-foreground mt-1 mb-4 max-w-xs">
                    Get started by creating your first edge-optimized redirect link.
                  </p>
                  <Button size="sm" className="rounded-none text-xs" onClick={() => setCreateOpen(true)}>
                    <Plus className="h-3 w-3 mr-1" /> Create First Link
                  </Button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table className="min-w-full">
                    <TableHeader className="bg-muted/40">
                      <TableRow>
                        <TableHead className="text-xs font-medium uppercase py-3">Slug</TableHead>
                        <TableHead className="text-xs font-medium uppercase py-3">Title</TableHead>
                        <TableHead className="text-xs font-medium uppercase py-3 hidden md:table-cell">Destination</TableHead>
                        <TableHead className="text-xs font-medium uppercase py-3 text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {linksList.map((link) => {
                        const isSelected = selectedLink?.id === link.id
                        return (
                          <TableRow 
                            key={link.id} 
                            onClick={() => setSelectedLink(link)}
                            className={`cursor-pointer hover:bg-muted/30 transition-colors ${isSelected ? 'bg-muted/50 border-l-2 border-l-primary' : ''}`}
                          >
                            <TableCell className="font-mono text-xs font-bold py-3 text-primary">
                              /{link.id}
                            </TableCell>
                            <TableCell className="max-w-[150px] truncate py-3 text-xs">
                              <span className="font-medium block">{link.title}</span>
                              <span className="text-[10px] text-muted-foreground block md:hidden truncate max-w-[120px]">{link.destinationUrl}</span>
                            </TableCell>
                            <TableCell className="max-w-[200px] truncate font-mono text-[11px] text-muted-foreground py-3 hidden md:table-cell">
                              {link.destinationUrl}
                            </TableCell>
                            <TableCell className="text-right py-3 flex justify-end gap-1.5" onClick={e => e.stopPropagation()}>
                              <Button 
                                variant="outline" 
                                size="icon-xs" 
                                className="h-7 w-7 rounded-none border-border"
                                onClick={() => handleCopy(link.id)}
                                title="Copy Shortened URL"
                              >
                                {copiedSlugs[link.id] ? <Check className="h-3 w-3 text-green-500" /> : <Copy className="h-3 w-3" />}
                              </Button>
                              <a 
                                href={`${API_URL}/${link.id}`} 
                                target="_blank" 
                                rel="noreferrer"
                                className="inline-flex items-center justify-center h-7 w-7 border border-border hover:bg-muted"
                                title="Open Link"
                              >
                                <ExternalLink className="h-3 w-3" />
                              </a>
                              <Button 
                                variant="destructive" 
                                size="icon-xs" 
                                className="h-7 w-7 rounded-none"
                                onClick={(e) => handleDelete(link.id, e)}
                                title="Delete Link"
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Right Section: Analytics Details (5 cols on lg) */}
        <section className="lg:col-span-5 flex flex-col gap-6">
          <div className="flex justify-between items-center h-11">
            <div>
              <h2 className="text-lg font-medium tracking-tight">Real-time Analytics</h2>
              <p className="text-xs text-muted-foreground">Performance insights for the selected short link</p>
            </div>
            
            {selectedLink && (
              <Button 
                variant="outline" 
                size="icon" 
                className="h-8 w-8 rounded-none border border-border"
                onClick={() => fetchAnalytics(selectedLink.id)}
                disabled={loadingAnalytics}
                title="Refresh Analytics"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingAnalytics ? 'animate-spin' : ''}`} />
              </Button>
            )}
          </div>

          {!selectedLink ? (
            <Card className="rounded-none border-border shadow-none h-[400px] flex flex-col justify-center items-center text-center p-6">
              <BarChart2 className="h-8 w-8 text-muted-foreground/30 mb-2" />
              <p className="text-xs font-medium text-muted-foreground">Select a link from the table to view analytics</p>
            </Card>
          ) : (
            <div className="space-y-6">
              {/* Summary card */}
              <Card className="rounded-none border-border shadow-none bg-muted/20">
                <CardHeader className="p-4 pb-2">
                  <CardTitle className="text-xs uppercase text-muted-foreground tracking-wider font-semibold">
                    Current Slug: /{selectedLink.id}
                  </CardTitle>
                  <CardDescription className="text-xs font-mono font-medium text-foreground truncate block">
                    {selectedLink.title}
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  <div className="text-3xl font-bold font-mono tracking-tighter">
                    {loadingAnalytics ? "..." : analytics?.totalClicks ?? 0}
                  </div>
                  <p className="text-[10px] text-muted-foreground uppercase font-semibold">Total Clicks (Last 7 Days)</p>
                </CardContent>
              </Card>

              {loadingAnalytics ? (
                <div className="h-64 flex flex-col justify-center items-center gap-2 border border-border">
                  <RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" />
                  <p className="text-xs text-muted-foreground font-mono">Loading data points...</p>
                </div>
              ) : analyticsError ? (
                <Card className="rounded-none border-destructive/20 border bg-destructive/5 p-4 text-center">
                  <p className="text-xs text-destructive font-mono">{analyticsError}</p>
                </Card>
              ) : !analytics || analytics.totalClicks === 0 ? (
                <Card className="rounded-none border-border shadow-none h-64 flex flex-col justify-center items-center text-center p-6">
                  <BarChart2 className="h-6 w-6 text-muted-foreground/30 mb-2" />
                  <p className="text-xs font-medium">No clicks recorded yet</p>
                  <p className="text-[11px] text-muted-foreground mt-1 max-w-xs leading-normal">
                    To populate data, click the redirect link at least once: <br />
                    <a 
                      href={`${API_URL}/${selectedLink.id}`} 
                      target="_blank" 
                      rel="noreferrer" 
                      className="font-mono text-primary underline hover:text-primary/80 break-all block mt-1.5"
                    >
                      {API_URL.replace(/^https?:\/\//, '')}/{selectedLink.id}
                    </a>
                  </p>
                </Card>
              ) : (
                <div className="space-y-6">
                  {/* Click Frequency Over Time Chart */}
                  <Card className="rounded-none border-border shadow-none">
                    <CardHeader className="p-4 pb-2">
                      <CardTitle className="text-xs uppercase tracking-wider font-semibold">Clicks Over Time</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 h-48">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={analytics.clicksByDate} margin={{ top: 5, right: 5, left: -25, bottom: 5 }}>
                          <XAxis 
                            dataKey="date" 
                            stroke="currentColor" 
                            fontSize={10} 
                            tickLine={false} 
                            axisLine={false} 
                            tickFormatter={(tick) => {
                              const parts = tick.split('-')
                              return parts.length > 2 ? `${parts[1]}/${parts[2]}` : tick
                            }}
                          />
                          <YAxis 
                            stroke="currentColor" 
                            fontSize={10} 
                            tickLine={false} 
                            axisLine={false} 
                            allowDecimals={false}
                          />
                          <Tooltip 
                            contentStyle={{ 
                              background: 'hsl(var(--card))', 
                              border: '1px solid hsl(var(--border))',
                              fontSize: 11,
                              borderRadius: 0,
                              fontFamily: 'monospace'
                            }} 
                            labelClassName="text-foreground font-semibold"
                          />
                          <Line 
                            type="monotone" 
                            dataKey="clicks" 
                            stroke="currentColor" 
                            strokeWidth={2} 
                            dot={{ strokeWidth: 2, r: 2 }} 
                            activeDot={{ r: 4 }} 
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>

                  {/* Geographic Origins Chart */}
                  <Card className="rounded-none border-border shadow-none">
                    <CardHeader className="p-4 pb-2">
                      <CardTitle className="text-xs uppercase tracking-wider font-semibold">Top Countries</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 h-48">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={analytics.clicksByCountry} margin={{ top: 5, right: 5, left: -25, bottom: 5 }}>
                          <XAxis 
                            dataKey="country" 
                            stroke="currentColor" 
                            fontSize={10} 
                            tickLine={false} 
                            axisLine={false} 
                          />
                          <YAxis 
                            stroke="currentColor" 
                            fontSize={10} 
                            tickLine={false} 
                            axisLine={false} 
                            allowDecimals={false}
                          />
                          <Tooltip 
                            contentStyle={{ 
                              background: 'hsl(var(--card))', 
                              border: '1px solid hsl(var(--border))',
                              fontSize: 11,
                              borderRadius: 0,
                              fontFamily: 'monospace'
                            }}
                            labelClassName="text-foreground font-semibold"
                          />
                          <Bar dataKey="clicks" fill="currentColor">
                            {analytics.clicksByCountry.map((_, index) => (
                              <Cell 
                                key={`cell-${index}`} 
                                fill={index === 0 ? "currentColor" : "currentColor"} 
                                opacity={Math.max(0.3, 1 - index * 0.15)}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>

                  {/* Referral Origins List */}
                  <Card className="rounded-none border-border shadow-none">
                    <CardHeader className="p-4 pb-2">
                      <CardTitle className="text-xs uppercase tracking-wider font-semibold">Top Traffic Referrers</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-1 max-h-48 overflow-y-auto">
                      <div className="space-y-2">
                        {analytics.clicksByReferrer.map((ref, idx) => (
                          <div key={idx} className="flex justify-between items-center text-xs border-b border-border/40 pb-1.5 last:border-0 last:pb-0">
                            <span className="truncate max-w-[200px] font-mono text-muted-foreground">{ref.referrer}</span>
                            <span className="font-mono font-medium">{ref.clicks} clicks</span>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )}
            </div>
          )}
        </section>
      </main>
      
      {/* 3. Footer */}
      <footer className="border-t border-border mt-12 py-6 px-6 text-center text-[10px] text-muted-foreground uppercase tracking-widest font-mono">
        &copy; {new Date().getFullYear()} LinkEdge Project &bull; Running on Edge Workers
      </footer>
    </div>
  )
}
