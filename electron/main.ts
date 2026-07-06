import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
import { getDb, getUserByUsername, getUserSecurityQuestion } from './db/index.js'

const require = createRequire(import.meta.url)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const bcryptjs = require('bcryptjs')
const xlsx = require('node-xlsx')
const PizZip = require('pizzip')
const Docxtemplater = require('docxtemplater')

// The built directory structure
//
// ├─┬─┬ dist
// │ │ └── index.html
// │ │
// │ ├─┬ dist-electron
// │ │ ├── main.js
// │ │ └── preload.mjs
// │
process.env.APP_ROOT = path.join(__dirname, '..')

// 🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST

let win: BrowserWindow | null

function createWindow() {
  win = new BrowserWindow({
    icon: path.join(process.env.VITE_PUBLIC, 'electron-vite.svg'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
    },
  })

  // Test active push message to Renderer-process.
  win.webContents.on('did-finish-load', () => {
    win?.webContents.send('main-process-message', (new Date).toLocaleString())
  })

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
  } else {
    // win.loadFile('dist/index.html')
    win.loadFile(path.join(RENDERER_DIST, 'index.html'))
  }
}

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
    win = null
  }
})

app.on('activate', () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

app.whenReady().then(() => {
  getDb()
  createWindow()
})

// --- Auth IPC handlers ---

ipcMain.handle('auth:login', async (_event, args: { username: string; password: string }) => {
  try {
    const user = getUserByUsername(args.username)
    if (!user) {
      return { success: false, error: 'Invalid username or password.' }
    }
    const match = bcryptjs.compareSync(args.password, user.password_hash)
    if (!match) {
      return { success: false, error: 'Invalid username or password.' }
    }
    return { success: true }
  } catch (err) {
    return { success: false, error: String(err) }
  }
})

ipcMain.handle('auth:getSecurityQuestion', async (_event, args: { username: string }) => {
  try {
    const question = getUserSecurityQuestion(args.username)
    if (!question) {
      return { success: false, error: 'User not found.' }
    }
    return { success: true, question }
  } catch (err) {
    return { success: false, error: String(err) }
  }
})

ipcMain.handle('auth:verifySecurityAnswer', async (_event, args: { username: string; answer: string }) => {
  try {
    const user = getUserByUsername(args.username)
    if (!user) {
      return { success: false, error: 'User not found.' }
    }
    const match = bcryptjs.compareSync(args.answer, user.security_answer_hash)
    if (!match) {
      return { success: false, error: 'Incorrect answer.' }
    }
    return { success: true }
  } catch (err) {
    return { success: false, error: String(err) }
  }
})

// --- Excel IPC handlers ---

ipcMain.handle('dialog:openFile', async () => {
  const result = await dialog.showOpenDialog(win!, {
    properties: ['openFile'],
    filters: [
      { name: 'Excel Files', extensions: ['xlsx', 'xls', 'csv'] },
    ],
  })

  if (result.canceled || result.filePaths.length === 0) {
    return null
  }

  return { filePath: result.filePaths[0] }
})

ipcMain.handle('dialog:confirm', async (_event, args: { title: string; message: string }) => {
  const result = await dialog.showMessageBox(win!, {
    type: 'question',
    title: args.title,
    message: args.message,
    buttons: ['Cancel', 'OK'],
    defaultId: 1,
    cancelId: 0,
  })

  return result.response === 1
})

ipcMain.handle('excel:read', async (_event, args: { filePath: string }) => {
  try {
    const sheets = xlsx.parse(args.filePath)
    const firstSheet = sheets[0]
    const data = firstSheet.data as (string | number | null)[][]

    if (data.length < 2) {
      return { success: false, error: 'File has no data rows' }
    }

    const headers = data[0].map((h) => String(h ?? '').trim())
    const rows: Record<string, string>[] = []

    for (let i = 1; i < data.length; i++) {
      const row: Record<string, string> = {}
      for (let j = 0; j < headers.length; j++) {
        row[headers[j]] = String(data[i]?.[j] ?? '').trim()
      }
      rows.push(row)
    }

    return { success: true, headers, rows }
  } catch (err) {
    return { success: false, error: String(err), headers: [], rows: [] }
  }
})

ipcMain.handle('excel:write', async (_event, args: {
  filePath: string
  headers: string[]
  rows: Record<string, string>[]
}) => {
  try {
    const data: string[][] = [args.headers]

    for (const row of args.rows) {
      const rowData = args.headers.map((h) => row[h] ?? '')
      data.push(rowData)
    }

    const buffer = xlsx.build([{ name: 'Sheet1', data }])
    fs.writeFileSync(args.filePath, buffer)

    return { success: true }
  } catch (err) {
    return { success: false, error: String(err) }
  }
})

// --- Template download ---

ipcMain.handle('template:download', async () => {
  try {
    const templatePath = (() => {
      const prodPath = path.join(__dirname, 'templates', 'common_data_template.xlsx')
      const devPath = path.join(process.env.APP_ROOT!, 'src', 'templates', 'common_data_template.xlsx')
      return fs.existsSync(prodPath) ? prodPath : devPath
    })()

    if (!fs.existsSync(templatePath)) {
      return { success: false, error: `Template not found: ${templatePath}` }
    }

    const folderResult = await dialog.showOpenDialog(win!, {
      title: 'Select Folder to Save Template',
      properties: ['openDirectory'],
    })

    if (folderResult.canceled || folderResult.filePaths.length === 0) {
      return { success: false, error: 'Folder selection cancelled' }
    }

    const folderPath = folderResult.filePaths[0]
    const destPath = path.join(folderPath, 'common_data_template.xlsx')

    fs.copyFileSync(templatePath, destPath)

    return { success: true, filePath: destPath }
  } catch (err) {
    return { success: false, error: String(err) }
  }
})

// --- Document generation ---

function uniqueFilename(folderPath: string, baseName: string): string {
  let filePath = path.join(folderPath, `${baseName}.docx`)
  if (!fs.existsSync(filePath)) return filePath

  let counter = 2
  // eslint-disable-next-line no-constant-condition
  while (true) {
    filePath = path.join(folderPath, `${baseName}_${counter}.docx`)
    if (!fs.existsSync(filePath)) return filePath
    counter++
  }
}

ipcMain.handle('document:generate', async (_event, args: { rows: Record<string, string>[] }) => {
  try {
    const templatePath = (() => {
      const prodPath = path.join(__dirname, 'templates', 'dp_extension.docx')
      const devPath = path.join(process.env.APP_ROOT!, 'src', 'templates', 'dp_extension.docx')
      return fs.existsSync(prodPath) ? prodPath : devPath
    })()

    if (!fs.existsSync(templatePath)) {
      return { success: false, error: `Template not found: ${templatePath}` }
    }

    const folderResult = await dialog.showOpenDialog(win!, {
      title: 'Select Output Folder',
      properties: ['openDirectory'],
    })

    if (folderResult.canceled || folderResult.filePaths.length === 0) {
      return { success: false, error: 'Folder selection cancelled' }
    }

    const folderPath = folderResult.filePaths[0]
    const templateContent = fs.readFileSync(templatePath)
    const errors: string[] = []
    let generated = 0

    for (const row of args.rows) {
      try {
        const baseName = `TPC-II_Brief_${row.so_no ?? 'output'}`
        const filePath = uniqueFilename(folderPath, baseName)

        const zip = new PizZip(templateContent)
        const doc = new Docxtemplater(zip, {
          paragraphLoop: true,
          linebreaks: true,
        })

        doc.setData(row)
        doc.render()

        const buffer = doc.getZip().generate({
          type: 'nodebuffer',
          compression: 'DEFLATE',
        })

        fs.writeFileSync(filePath, buffer)
        generated++
      } catch (err) {
        errors.push(`Row ${row.so_no ?? 'unknown'}: ${String(err)}`)
      }
    }

    return {
      success: true,
      folder: folderPath,
      generated,
      failed: errors.length,
      errors: errors.length > 0 ? errors : undefined,
    }
  } catch (err) {
    return { success: false, error: String(err) }
  }
})

ipcMain.handle('document:generateDpLetter', async (_event, args: Record<string, unknown>) => {
  try {
    const templatePath = (() => {
      const prodPath = path.join(__dirname, 'templates', 'dp_letter_template.docx')
      const devPath = path.join(process.env.APP_ROOT!, 'src', 'templates', 'dp_letter_template.docx')
      return fs.existsSync(prodPath) ? prodPath : devPath
    })()

    if (!fs.existsSync(templatePath)) {
      return { success: false, error: `Template not found: ${templatePath}` }
    }

    const folderResult = await dialog.showOpenDialog(win!, {
      title: 'Select Output Folder',
      properties: ['openDirectory'],
    })

    if (folderResult.canceled || folderResult.filePaths.length === 0) {
      return { success: false, error: 'Folder selection cancelled' }
    }

    const folderPath = folderResult.filePaths[0]
    const baseName = `DP_Letter_${args.so_no ?? 'output'}`
    const filePath = uniqueFilename(folderPath, baseName)

    const templateContent = fs.readFileSync(templatePath)
    const zip = new PizZip(templateContent)
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
    })

    doc.setData(args)
    doc.render()

    const buffer = doc.getZip().generate({
      type: 'nodebuffer',
      compression: 'DEFLATE',
    })

    fs.writeFileSync(filePath, buffer)

    return { success: true, filePath }
  } catch (err) {
    return { success: false, error: String(err) }
  }
})

ipcMain.handle('document:generateDpApproval', async (_event, args: Record<string, unknown>) => {
  try {
    const templatePath = (() => {
      const prodPath = path.join(__dirname, 'templates', 'dp_approval_template.docx')
      const devPath = path.join(process.env.APP_ROOT!, 'src', 'templates', 'dp_approval_template.docx')
      return fs.existsSync(prodPath) ? prodPath : devPath
    })()

    if (!fs.existsSync(templatePath)) {
      return { success: false, error: `Template not found: ${templatePath}` }
    }

    const folderResult = await dialog.showOpenDialog(win!, {
      title: 'Select Output Folder',
      properties: ['openDirectory'],
    })

    if (folderResult.canceled || folderResult.filePaths.length === 0) {
      return { success: false, error: 'Folder selection cancelled' }
    }

    const folderPath = folderResult.filePaths[0]
    const baseName = `DP_Approval_${args.so_no ?? 'output'}`
    const filePath = uniqueFilename(folderPath, baseName)

    const templateContent = fs.readFileSync(templatePath)
    const zip = new PizZip(templateContent)
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
    })

    doc.setData(args)
    doc.render()

    const buffer = doc.getZip().generate({
      type: 'nodebuffer',
      compression: 'DEFLATE',
    })

    fs.writeFileSync(filePath, buffer)

    return { success: true, filePath }
  } catch (err) {
    return { success: false, error: String(err) }
  }
})

ipcMain.handle('document:generateDpApprovalBatch', async (_event, args: { rows: Record<string, string>[] }) => {
  try {
    const templatePath = (() => {
      const prodPath = path.join(__dirname, 'templates', 'dp_approval_template.docx')
      const devPath = path.join(process.env.APP_ROOT!, 'src', 'templates', 'dp_approval_template.docx')
      return fs.existsSync(prodPath) ? prodPath : devPath
    })()

    if (!fs.existsSync(templatePath)) {
      return { success: false, error: `Template not found: ${templatePath}` }
    }

    const folderResult = await dialog.showOpenDialog(win!, {
      title: 'Select Output Folder',
      properties: ['openDirectory'],
    })

    if (folderResult.canceled || folderResult.filePaths.length === 0) {
      return { success: false, error: 'Folder selection cancelled' }
    }

    const folderPath = folderResult.filePaths[0]
    const templateContent = fs.readFileSync(templatePath)
    const currentDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' })
    const errors: string[] = []
    let generated = 0

    for (const row of args.rows) {
      try {
        const payload = {
          so_no: row.so_no ?? '',
          current_date: currentDate,
          gemc_no: row.gemc_no ?? '',
          gemc_date: row.gemc_date ?? '',
          sap_order_no: row.sap_order_no ?? '',
          sap_order_date: row.sap_order_date ?? '',
          supplier_name: row.supplier_name ?? '',
          item_name: row.item_name ?? '',
          item_nomenclature: row.item_nomenclature ?? '',
          qty: row.qty ?? '',
          unit_rate: row.unit_rate ?? '',
          total_cost: row.total_cost ?? '',
          psd: row.psd ?? '',
          end_use: row.end_use ?? '',
          p_number: row.p_number ?? '',
          material_no: row.material_no ?? '',
          original_dp: row.original_dp ?? '',
          datasheet_date: row.datasheet_date ?? '',
        }

        const baseName = `DP_Approval_${row.so_no ?? 'output'}`
        const filePath = uniqueFilename(folderPath, baseName)

        const zip = new PizZip(templateContent)
        const doc = new Docxtemplater(zip, {
          paragraphLoop: true,
          linebreaks: true,
        })

        doc.setData(payload)
        doc.render()

        const buffer = doc.getZip().generate({
          type: 'nodebuffer',
          compression: 'DEFLATE',
        })

        fs.writeFileSync(filePath, buffer)
        generated++
      } catch (err) {
        errors.push(`Row ${row.so_no ?? 'unknown'}: ${String(err)}`)
      }
    }

    return {
      success: true,
      folder: folderPath,
      generated,
      failed: errors.length,
      errors: errors.length > 0 ? errors : undefined,
    }
  } catch (err) {
    return { success: false, error: String(err) }
  }
})
