import { describe, expect, it } from 'vitest'
import { carStateTool, coachInstructions, realtimeSession } from './live-config'

describe('live coach instructions', () => {
  it('grounds short bilingual practice advice in the measured state', () => {
    const instructions = coachInstructions({ trigger: 'traffic' })
    for (const rule of [
      /GostanAI.*calm parking-practice coach.*Malaysian driving simulator/i,
      /learner's language.*English, Bahasa Melayu or a mix/i,
      /at most two short sentences/i,
      /before saying any number.*call get_car_state.*exactly.*metres with two decimals/i,
      /turnOffset.*later than the reference.*earlier/i,
      /moving.*no timing or distance instruction.*stop first/i,
      /never say.*pass JPJ.*ready for the road/i,
      /practice only, not official JPJ scoring/i,
      /cannot move the car, time a cue or score an attempt/i,
      /a waiting car makes them rush/
    ]) {
      expect(instructions).toMatch(rule)
    }
    expect(instructions).not.toContain('turn-in marker')
    expect(coachInstructions({ trigger: 'marker' })).toContain('they lose the turn-in marker')
    expect(coachInstructions({ trigger: 'pedestrian' })).toContain('people walking behind the car')
  })

  it('includes only the trimmed first 300 characters of a non-empty note', () => {
    const prompt = (note?: string) => coachInstructions({ trigger: 'marker', note })
    expect(prompt()).not.toContain("learner's own words")
    expect(prompt('  \n')).toBe(prompt())
    expect(prompt('  Saya lupa  ')).toContain(`The learner's own words: "Saya lupa"`)
    expect(prompt('  ' + 'a'.repeat(301))).toContain(`"${'a'.repeat(300)}"`)
  })

  it('sets up manual turns, Marin audio and the measured state tool', () => {
    const input = { model: 'test-model', trigger: 'traffic', note: 'a van' } as const
    expect(carStateTool).toEqual({
      type: 'function',
      name: 'get_car_state',
      description:
        'Returns the measured practice-car state captured when the learner released Talk. ' +
        'Call it before saying any number.',
      parameters: { type: 'object', properties: {}, additionalProperties: false }
    })
    expect(realtimeSession(input)).toEqual({
      type: 'realtime',
      model: input.model,
      instructions: coachInstructions(input),
      max_output_tokens: 200,
      audio: { input: { turn_detection: null }, output: { voice: 'marin' } },
      tools: [carStateTool],
      tool_choice: 'auto'
    })
  })
})
