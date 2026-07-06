import { useState, useMemo } from 'react'
import { LayoutDashboard, FileUp, Download, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import { Field, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { useSimpleExcelStore } from '@/store/simpleExcelStore'

const docButtons = [
  'DP Approval',
  'DP Approval Letter',
  'Option Approval',
  'Option Letter',
  'Option Amendment',
  'Option Amendment Letter',
]

export default function Home() {
  const { rows, setFilePath, setExcelData } = useSimpleExcelStore()
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [selectedSoNo, setSelectedSoNo] = useState('')

  const soNumbers = useMemo(
    () => [...new Set(rows.map((r) => r.so_no).filter(Boolean))],
    [rows],
  )

  const [activeDocButton, setActiveDocButton] = useState<string | null>(null)
  const [updatedStaggerEndDates, setUpdatedStaggerEndDates] = useState('')
  const [staggersConfirmStatus, setStaggersConfirmStatus] = useState<string | null>(null)
  const [docError, setDocError] = useState<string | null>(null)
  const [confirmedEndDates, setConfirmedEndDates] = useState<string[]>([])
  const [confirmed, setConfirmed] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [genStatus, setGenStatus] = useState<string | null>(null)

  const selectedRow = useMemo(
    () => rows.find((r) => r.so_no === selectedSoNo) ?? null,
    [rows, selectedSoNo],
  )

  const noOfStaggers = useMemo(
    () => parseInt(selectedRow?.no_of_staggers ?? '0', 10) || 0,
    [selectedRow],
  )

  const staggerQtys = useMemo(
    () => selectedRow?.staggers_qty?.split('\n').map((s) => s.trim()) ?? [],
    [selectedRow],
  )

  const staggerStarts = useMemo(
    () => selectedRow?.staggers_start?.split('\n').map((s) => s.trim()) ?? [],
    [selectedRow],
  )

  const staggerEnds = useMemo(
    () => selectedRow?.staggers_end?.split('\n').map((s) => s.trim()) ?? [],
    [selectedRow],
  )

  const ordinalLabel = (n: number): string => {
    const s = ['th', 'st', 'nd', 'rd']
    const v = n % 100
    return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]} Stagger`
  }

  const forStaggers = useMemo(() =>
    Array.from({ length: noOfStaggers }, (_, i) => ({
      item_code: selectedRow?.item_code ?? '',
      start: staggerStarts[i] ?? '',
      end: staggerEnds[i] ?? '',
      qty: staggerQtys[i] ?? '',
      label: ordinalLabel(i + 1),
    })),
    [noOfStaggers, staggerStarts, staggerEnds, staggerQtys, selectedRow],
  )

  const readStaggers = useMemo(() =>
    Array.from({ length: noOfStaggers }, (_, i) => ({
      item_code: selectedRow?.item_code ?? '',
      start: staggerStarts[i] ?? '',
      end: confirmedEndDates[i] ?? staggerEnds[i] ?? '',
      qty: staggerQtys[i] ?? '',
      label: ordinalLabel(i + 1),
    })),
    [noOfStaggers, staggerStarts, staggerEnds, staggerQtys, confirmedEndDates, selectedRow],
  )

  const buildPayload = () => ({
    so_no: selectedRow?.so_no ?? '',
    current_date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' }),
    supplier_name: selectedRow?.supplier_name ?? '',
    supplier_address: selectedRow?.supplier_address ?? '',
    gemc_no: selectedRow?.gemc_no ?? '',
    gemc_date: selectedRow?.gemc_date ?? '',
    order_date: selectedRow?.order_date ?? '',
    sap_order_no: selectedRow?.sap_order_no ?? '',
    sap_date: selectedRow?.sap_order_date ?? '',
    for_staggers: forStaggers,
    read_staggers: readStaggers,
  })

  const buildDpApprovalPayload = () => ({
    so_no: selectedRow?.so_no ?? '',
    current_date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' }),
    gemc_no: selectedRow?.gemc_no ?? '',
    gemc_date: selectedRow?.gemc_date ?? '',
    sap_order_no: selectedRow?.sap_order_no ?? '',
    sap_order_date: selectedRow?.sap_order_date ?? '',
    supplier_name: selectedRow?.supplier_name ?? '',
    item_name: selectedRow?.item_name ?? '',
    item_nomenclature: selectedRow?.item_nomenclature ?? '',
    qty: selectedRow?.qty ?? '',
    unit_rate: selectedRow?.unit_rate ?? '',
    total_cost: selectedRow?.total_cost ?? '',
    psd: selectedRow?.psd ?? '',
    end_use: selectedRow?.end_use ?? '',
    p_number: selectedRow?.p_number ?? '',
    material_no: selectedRow?.material_no ?? '',
    original_dp: selectedRow?.original_dp ?? '',
    datasheet_date: selectedRow?.datasheet_date ?? '',
  })

  const dpApprovalFields = useMemo(() => {
    if (!selectedRow) return []
    const p = buildDpApprovalPayload()
    return [
      { field: 'S.O No', value: p.so_no },
      { field: 'Current Date', value: p.current_date },
      { field: 'GEMC Contract No', value: p.gemc_no },
      { field: 'GEMC Contract Date', value: p.gemc_date },
      { field: 'SAP Order No', value: p.sap_order_no },
      { field: 'SAP Order Date', value: p.sap_order_date },
      { field: 'Supplier Name', value: p.supplier_name },
      { field: 'Item Name', value: p.item_name },
      { field: 'Item Nomenclature', value: p.item_nomenclature },
      { field: 'Total Quantity', value: p.qty },
      { field: 'Unit Rate', value: p.unit_rate },
      { field: 'Total Cost', value: p.total_cost },
      { field: 'PSD', value: p.psd },
      { field: 'End Use', value: p.end_use },
      { field: 'P Number', value: p.p_number },
      { field: 'Material No', value: p.material_no },
      { field: 'Original DP', value: p.original_dp },
      { field: 'Datasheet Date', value: p.datasheet_date },
    ]
  }, [selectedRow])

  const handleDocButtonClick = (label: string) => {
    if (rows.length === 0) {
      setDocError('Import an Excel file first.')
      return
    }
    setDocError(null)
    setStaggersConfirmStatus(null)
    setGenStatus(null)
    setConfirmed(false)
    setConfirmedEndDates([])
    if (label === activeDocButton) {
      setActiveDocButton(null)
      return
    }
    setActiveDocButton(label)
    setUpdatedStaggerEndDates(staggerEnds.join('\n'))
  }

  const handleConfirmStaggers = () => {
    const updatedEnds = updatedStaggerEndDates.split('\n').map((s) => s.trim()).filter(Boolean)
    if (updatedEnds.length !== noOfStaggers) {
      setStaggersConfirmStatus(`Expected ${noOfStaggers} staggers, got ${updatedEnds.length}`)
      return
    }
    setConfirmedEndDates(updatedEnds)
    setConfirmed(true)
    setStaggersConfirmStatus('Stagger end dates confirmed')
  }

  const handleGenerateDocument = async () => {
    setGenStatus(null)
    setGenerating(true)
    try {
      const payload = buildPayload()
      const result = await window.ipcRenderer.invoke('document:generateDpLetter', payload)
      if (!result.success) {
        setGenStatus(result.error ?? 'Failed to generate document')
      } else {
        setGenStatus(`Document saved to ${result.filePath}`)
      }
    } catch (err) {
      setGenStatus(String(err))
    } finally {
      setGenerating(false)
    }
  }

  const handleGenerateDpApproval = async () => {
    setGenStatus(null)
    setGenerating(true)
    try {
      const payload = buildDpApprovalPayload()
      const result = await window.ipcRenderer.invoke('document:generateDpApproval', payload)
      if (!result.success) {
        setGenStatus(result.error ?? 'Failed to generate document')
      } else {
        setGenStatus(`Document saved to ${result.filePath}`)
      }
    } catch (err) {
      setGenStatus(String(err))
    } finally {
      setGenerating(false)
    }
  }

  const handleGenerateAllDpApproval = async () => {
    setGenStatus(null)
    setGenerating(true)
    try {
      const result = await window.ipcRenderer.invoke('document:generateDpApprovalBatch', { rows })
      if (!result.success) {
        setGenStatus(result.error ?? 'Failed to generate documents')
      } else {
        setGenStatus(
          `Generated ${result.generated} document${result.generated !== 1 ? 's' : ''} to ${result.folder}${result.failed > 0 ? ` (${result.failed} failed)` : ''}`
        )
      }
    } catch (err) {
      setGenStatus(String(err))
    } finally {
      setGenerating(false)
    }
  }

  const handleImportExcel = async () => {
    setStatus(null)
    try {
      const result = await window.ipcRenderer.invoke('dialog:openFile')
      if (!result?.filePath) return

      setFilePath(result.filePath)
      setLoading(true)

      const data = await window.ipcRenderer.invoke('excel:read', {
        filePath: result.filePath,
      })

      if (!data.success) {
        setStatus(data.error ?? 'Failed to read file')
        return
      }

      setExcelData(data.headers, data.rows)
      setDocError(null)
      setStatus(`Loaded ${data.rows.length} rows`)
    } catch (err) {
      setStatus(String(err))
    } finally {
      setLoading(false)
    }
  }

  const handleDownloadTemplate = async () => {
    setStatus(null)
    try {
      const result = await window.ipcRenderer.invoke('template:download')
      if (!result.success) {
        if (result.error !== 'Folder selection cancelled') {
          setStatus(result.error ?? 'Failed to download template')
        }
        return
      }
      setStatus(`Template saved to ${result.filePath}`)
    } catch (err) {
      setStatus(String(err))
    }
  }

  return (
    <div>
      <h2 className="text-2xl font-bold flex items-center gap-2 mb-6">
        <LayoutDashboard size={24} /> Dashboard
      </h2>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Load Excel Sheet</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3">
            <Button onClick={handleImportExcel} disabled={loading}>
              <FileUp className="mr-2" size={16} />
              {loading ? 'Loading...' : 'Import Excel File'}
            </Button>
            <Button variant="outline" onClick={handleDownloadTemplate}>
              <Download className="mr-2" size={16} />
              Download Template
            </Button>
          </div>
          {status && (
            <p className="text-sm text-muted-foreground mt-2">{status}</p>
          )}
        </CardContent>
      </Card>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Generate Documents</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-4">
            <Field>
              <FieldLabel>S.O Number</FieldLabel>
              <Select
                className="max-w-xs"
                value={selectedSoNo}
                onChange={(e) => {
                  setSelectedSoNo(e.target.value)
                  setConfirmed(false)
                  setConfirmedEndDates([])
                  setStaggersConfirmStatus(null)
                }}
              >
                <option value="">Select S.O Number...</option>
                {soNumbers.map((so) => (
                  <option key={so} value={so}>{so}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {docButtons.map((label) => (
              <Card key={label} size="sm">
                <CardContent className="flex justify-center py-4">
                  <Button
                    variant={activeDocButton === label ? 'default' : 'outline'}
                    className="w-full"
                    onClick={() => handleDocButtonClick(label)}
                  >
                    <FileText className="mr-2" size={16} />
                    {label}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
          {docError && (
            <p className="text-sm text-destructive mt-3">{docError}</p>
          )}
        </CardContent>
      </Card>

      {activeDocButton === 'DP Approval Letter' && selectedRow && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>DP Approval Letter</CardTitle>
          </CardHeader>
          <CardContent>
            <h3 className="text-sm font-medium mb-3">Old Data</h3>
            <div className="border rounded-md mb-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Stagger Start Date</TableHead>
                    <TableHead>Stagger End Date</TableHead>
                    <TableHead>Quantity</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {forStaggers.map((row, i) => (
                    <TableRow key={i}>
                      <TableCell>{row.start}</TableCell>
                      <TableCell>{row.end}</TableCell>
                      <TableCell>{row.qty}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="mb-4">
              <Field>
                <FieldLabel>Updated Stagger End Dates</FieldLabel>
                <Textarea
                  value={updatedStaggerEndDates}
                  onChange={(e) => {
                    setUpdatedStaggerEndDates(e.target.value)
                    setStaggersConfirmStatus(null)
                  }}
                  rows={noOfStaggers}
                  placeholder="Enter updated stagger end dates, one per line"
                />
              </Field>
            </div>

            {staggersConfirmStatus && (
              <p className={`text-sm mb-3 ${
                staggersConfirmStatus.startsWith('Expected')
                  ? 'text-destructive'
                  : 'text-green-600 dark:text-green-400'
              }`}>
                {staggersConfirmStatus}
              </p>
            )}

            <Button onClick={handleConfirmStaggers}>
              Confirm
            </Button>
            {confirmed && (
              <Button onClick={handleGenerateDocument} className="ml-3" disabled={generating}>
                {generating ? 'Generating...' : 'Generate Document'}
              </Button>
            )}
            {genStatus && (
              <p className={`text-sm mt-3 ${
                genStatus.startsWith('Document saved')
                  ? 'text-green-600 dark:text-green-400'
                  : 'text-destructive'
              }`}>
                {genStatus}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {activeDocButton === 'DP Approval' && selectedRow && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>DP Approval</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="border rounded-md mb-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Field</TableHead>
                    <TableHead>Value</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dpApprovalFields.map((row, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-medium">{row.field}</TableCell>
                      <TableCell>{row.value}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <Button onClick={handleGenerateDpApproval} disabled={generating}>
              {generating ? 'Generating...' : 'Generate Document'}
            </Button>
            <Button onClick={handleGenerateAllDpApproval} disabled={generating} variant="outline" className="ml-3">
              {generating ? 'Generating...' : 'Generate All Documents'}
            </Button>
            {genStatus && (
              <p className={`text-sm mt-3 ${
                genStatus.startsWith('Document saved') || genStatus.startsWith('Generated')
                  ? 'text-green-600 dark:text-green-400'
                  : 'text-destructive'
              }`}>
                {genStatus}
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
