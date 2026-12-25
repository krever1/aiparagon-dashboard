import { expect, test } from '@playwright/test'
import { SENDER_URL, dsForFile, dsForProposal, dsOpen, dsRowsOf, dsToFile, signedName, signerProblem, signersOf, withEnding } from '../../src/lib/catalyst/docusign'

// DocuSign's rules without a browser (the current dashboard's v177): n8n's list read safely, which envelopes belong to a
// file or a proposal, which need filing, the signers' checks and the signed copy's name. Made-up envelopes only.

const raw = [
  { envelope_id: 'e1', status: 'COMPLETED', doc_name: 'Letter.pdf', lead_email: ' Pat.Example@Example.com ', source: 'file', file_id: 7, signers: [{ name: 'Pat', email: 'p@x.io', status: 'completed' }], completed_ms: '5', filed_ms: 0 },
  { envelope_id: 'e2', status: 'sent', doc_name: 'Proposal - Ridge.html', lead_email: 'pat.example@example.com', source: 'proposal', signers: 'nope' },
  { envelope_id: '', status: 'sent' },
  null,
  'text',
]

test('dsRowsOf: an id and a status each; emails in lower case; numbers as numbers; anything else dropped', () => {
  const rows = dsRowsOf(raw)
  expect(rows.map((r) => r.envelope_id)).toEqual(['e1', 'e2'])
  expect(rows[0]).toMatchObject({ status: 'completed', lead_email: 'pat.example@example.com', file_id: '7', completed_ms: 5, filed_ms: 0 })
  expect(rows[1].signers).toEqual([])
  expect(dsRowsOf({ rows: [] })).toEqual([])
})

test('which envelopes are a file’s or a proposal’s, which need filing, which are still open', () => {
  const rows = dsRowsOf(raw)
  expect(dsForFile(rows, '7').map((r) => r.envelope_id)).toEqual(['e1'])
  expect(dsForFile(rows, '8')).toEqual([])
  expect(dsForProposal(rows, 'PAT.example@example.com').map((r) => r.envelope_id)).toEqual(['e2'])
  expect(rows.filter(dsToFile).map((r) => r.envelope_id)).toEqual(['e1'])
  expect(dsToFile({ ...rows[0], filed_ms: 9 })).toBe(false)
  expect(dsToFile({ ...rows[0], lead_email: '' })).toBe(false)
  expect(['draft', 'sent', 'delivered', 'completed', 'declined', 'voided'].map(dsOpen)).toEqual([true, true, true, false, false, false])
})

test('the signers: someone to sign, a name and an email each, at most 10; empty rows left out', () => {
  expect(signerProblem([{ name: '', email: '' }])).toBe('Add who signs.')
  expect(signerProblem([{ name: 'Pat', email: 'pat@' }])).toBe('Each signer needs a name and an email address.')
  expect(signerProblem([{ name: '', email: 'pat@example.com' }])).toBe('Each signer needs a name and an email address.')
  expect(signerProblem([{ name: 'Pat', email: 'pat@example.com' }, { name: '', email: '' }])).toBe('')
  expect(signerProblem(Array.from({ length: 11 }, (_, i) => ({ name: 'S' + i, email: 's' + i + '@example.com' })))).toBe('Up to 10 people can sign one document.')
  expect(signersOf([{ name: ' Pat ', email: ' pat@example.com ' }, { name: '', email: '' }])).toEqual([{ name: 'Pat', email: 'pat@example.com' }])
})

test('the signed copy’s name, a name with an ending, and DocuSign’s own window only', () => {
  expect(signedName('Engagement letter.pdf')).toBe('Engagement letter - signed.pdf')
  expect(signedName('Proposal and Scope of Work - Ridge.html')).toBe('Proposal and Scope of Work - Ridge - signed.pdf')
  expect(signedName('<b>/x?.docx')).toBe('bx - signed.pdf')
  expect(signedName('')).toBe('Document - signed.pdf')
  expect(withEnding('Engagement letter', 'pat/1-letter.PDF')).toBe('Engagement letter.pdf')
  expect(withEnding('Letter.docx', 'pat/1-letter.pdf')).toBe('Letter.docx')
  expect(withEnding('Notes', 'pat/notes')).toBe('Notes')
  expect(SENDER_URL.test('https://appdemo.docusign.com/send/prepare/1')).toBe(true)
  expect(SENDER_URL.test('https://na4.docusign.net/Signing/1')).toBe(true)
  expect(SENDER_URL.test('https://docusign.com.evil.example/x')).toBe(false)
  expect(SENDER_URL.test('javascript:alert(1)')).toBe(false)
})
