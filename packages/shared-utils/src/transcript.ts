import {
  meetingBaasOutputTranscriptionSchema,
  type MeetingBaasTranscriptWord,
  type MeetingTranscriptLowConfidenceWord,
  type MeetingTranscriptTurn
} from '@repo/shared-validations/meeting'

/** Deepgram word confidence below which a word is marked as uncertain. */
const _LOW_CONFIDENCE_THRESHOLD = 0.6

const _TRAILING_PUNCTUATION = /\p{P}+$/u

function _isLowConfidenceWord(
  word: MeetingBaasTranscriptWord
): word is MeetingTranscriptLowConfidenceWord {
  return (
    word.confidence !== undefined && word.confidence < _LOW_CONFIDENCE_THRESHOLD
  )
}

function _markToken(token: string): string {
  const punctuation = _TRAILING_PUNCTUATION.exec(token)?.[0] ?? ''
  return `[${token.slice(0, token.length - punctuation.length)}?]${punctuation}`
}

/**
 * Marks each low-confidence word in `text` as `[word?]`. Deepgram's text and
 * words line up one to one; when they do not, the text is left unmarked.
 */
function _markLowConfidenceWords(
  text: string,
  words: MeetingBaasTranscriptWord[]
): string {
  const tokens = text.split(/\s+/)
  if (tokens.length !== words.length) {
    return text
  }

  return tokens
    .map((token, index) => {
      const word = words[index]
      return word && _isLowConfidenceWord(word) ? _markToken(token) : token
    })
    .join(' ')
}

/**
 * One turn per non-empty utterance, in order of start time. Throws when the
 * transcript is not valid JSON or not a MeetingBaas transcript.
 */
function getMeetingTranscriptTurns(
  rawTranscript: string
): MeetingTranscriptTurn[] {
  const { result } = meetingBaasOutputTranscriptionSchema.parse(
    JSON.parse(rawTranscript)
  )

  return result.utterances
    .filter((utterance) => utterance.text.trim())
    .sort((a, b) => (a.start ?? 0) - (b.start ?? 0))
    .map((utterance, turnIndex) => {
      const words = utterance.words ?? []
      const startSec = utterance.start ?? 0
      const speaker = utterance.speaker?.trim()

      return {
        turnIndex,
        startSec,
        endSec: utterance.end ?? startSec,
        speaker: speaker ? speaker : null,
        text: _markLowConfidenceWords(utterance.text.trim(), words),
        metadata: {
          confidence: utterance.confidence ?? null,
          language: utterance.language ?? null,
          lowConfidenceWords: words.filter(_isLowConfidenceWord)
        }
      }
    })
}

export { getMeetingTranscriptTurns }
