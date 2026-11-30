/**
 * MSG-41: the French file is held to the rule the English and Spanish ones are: no line Grid
 * writes in French reads as a pass or an approval.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { en, loadLanguage, placeholders, say, type MessageKey } from '@ongrid/floorplan/messages'
import { approvalWords } from '../..'

beforeAll(() => loadLanguage('fr'))

describe('French words that read as a pass or an approval (MSG-41)', () => {
  it('are found, whatever their ending, outside quoted names', () => {
    expect(approvalWords('Le plan est conforme à la norme')).toEqual(['conforme'])
    expect(approvalWords('Projet approuvé et homologué')).toEqual(['approuvé', 'homologué'])
    expect(approvalWords('Un plan validé, certifié, autorisé')).toEqual(['certifié', 'validé', 'autorisé'])
    expect(approvalWords('Pièce "Approuvé" : usage non indiqué')).toEqual([])
    expect(approvalWords('Grid lit "conforme"')).toEqual([])
  })

  it('are in no French line, except where the English line itself quotes such a word', () => {
    const found: string[] = []
    for (const key of Object.keys(en) as MessageKey[]) {
      if (approvalWords(en[key]).length > 0) continue
      const values = Object.fromEntries(placeholders(en[key]).map((holder) => [holder, ' ']))
      const words = approvalWords(say('fr', key, values))
      if (words.length > 0) found.push(`${key}: ${words.join(', ')}`)
    }
    expect(found).toEqual([])
  })
})
