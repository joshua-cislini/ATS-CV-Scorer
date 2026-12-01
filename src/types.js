// @ts-check

/**
 * Shared JSDoc type contracts for the Privacy-First ATS Parseability & Alignment Diagnostic.
 * All modules import types from this file via JSDoc `@import` or `@typedef` references.
 */

/**
 * @typedef {Object} TextItemBox
 * @property {string} str
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 * @property {string} fontName
 * @property {boolean} hasEOL
 * @property {number} page
 * @property {number} streamIndex
 * @property {number} startOffset
 * @property {number} endOffset
 */

/**
 * @typedef {Object} PageGeometry
 * @property {number} pageNumber
 * @property {number} width
 * @property {number} height
 * @property {TextItemBox[]} items
 * @property {string} rawText
 * @property {number} charCount
 * @property {string} headerFooterText
 * @property {string[]} linkUrls
 */

/**
 * @typedef {Object} DocxStructureStats
 * @property {number} paragraphCount
 * @property {number} tableCount
 * @property {number} nestedTableCount
 * @property {number} maxTableColumns
 * @property {number} tableCharCount
 * @property {number} totalBodyCharCount
 * @property {number} tableTextRatio
 * @property {number} textBoxCount
 * @property {number} textBoxCharCount
 * @property {string[]} textBoxTexts
 * @property {number} imageCount
 * @property {number} multiColumnSections
 * @property {string[]} headingTexts
 */

/**
 * @typedef {Object} ParsedDocument
 * @property {string} fileName
 * @property {'pdf' | 'docx' | 'sample'} fileType
 * @property {number} fileSizeBytes
 * @property {number} pageCount
 * @property {string} rawText
 * @property {string} bodyText
 * @property {string} headerFooterText
 * @property {PageGeometry[]} pages
 * @property {DocxStructureStats | null} docxStats
 * @property {string[]} linkUrls
 * @property {string} parserEngine
 * @property {string[]} parseWarnings
 */

/**
 * @typedef {Object} ReadingOrderAnomaly
 * @property {number} page
 * @property {number} startOffset
 * @property {number} endOffset
 * @property {'cross-column-interleave' | 'backward-jump' | 'floating-box'} kind
 * @property {string} description
 * @property {string} snippet
 */

/**
 * @typedef {Object} EncodingAnomaly
 * @property {number} startOffset
 * @property {number} endOffset
 * @property {string} char
 * @property {string} codePoint
 * @property {'replacement' | 'private-use' | 'control' | 'broken-ligature' | 'spaced-letters'} kind
 * @property {string} description
 */

/**
 * @typedef {Object} DiagnosticCheck
 * @property {string} id
 * @property {string} title
 * @property {'pass' | 'warn' | 'fail' | 'info'} status
 * @property {number} score
 * @property {number} maxScore
 * @property {string} summary
 * @property {string[]} details
 * @property {string | null} fix
 */

/**
 * @typedef {Object} CategoryResult
 * @property {'extractability' | 'layout' | 'structure' | 'alignment'} id
 * @property {string} title
 * @property {number} score
 * @property {number} maxScore
 * @property {'pass' | 'warn' | 'fail' | 'info'} status
 * @property {string} summary
 * @property {DiagnosticCheck[]} checks
 * @property {boolean} [skipped]
 */

/**
 * @typedef {Object} HeaderOnlyContact
 * @property {string} type
 * @property {string} value
 */

/**
 * @typedef {Object} DetectedSection
 * @property {string} category
 * @property {string} heading
 * @property {number} lineNumber
 */

/**
 * @typedef {Object} DetectedDateRange
 * @property {string} raw
 * @property {string} format
 * @property {number} lineNumber
 */

/**
 * @typedef {Object} ExtractedEntities
 * @property {string[]} emails
 * @property {string[]} phones
 * @property {string[]} linkedin
 * @property {string[]} github
 * @property {string[]} portfolios
 * @property {string | null} location
 * @property {HeaderOnlyContact[]} headerOnlyContacts
 * @property {DetectedSection[]} sections
 * @property {DetectedDateRange[]} dateRanges
 * @property {string[]} skillsFound
 * @property {string[]} actionVerbs
 * @property {string[]} metrics
 */

/**
 * @typedef {Object} MatchedKeyword
 * @property {string} canonical
 * @property {string} display
 * @property {string[]} matchedAs
 * @property {number} jdCount
 * @property {number} cvCount
 */

/**
 * @typedef {Object} MissingKeyword
 * @property {string} canonical
 * @property {string} display
 * @property {number} jdCount
 * @property {number} weight
 */

/**
 * @typedef {Object} KeywordAnalysis
 * @property {boolean} jdProvided
 * @property {number} totalJdKeywords
 * @property {MatchedKeyword[]} matched
 * @property {MissingKeyword[]} missing
 * @property {number} overlapRatio
 */

/**
 * @typedef {Object} LayoutSummary
 * @property {boolean} isMultiColumn
 * @property {number[]} multiColumnPages
 * @property {number} columnCountEstimate
 * @property {ReadingOrderAnomaly[]} readingOrderAnomalies
 * @property {number} interleavedLineCount
 * @property {number} backwardJumpCount
 * @property {number[]} tableGridPages
 * @property {number} tableGridRowCount
 * @property {string} summary
 */

/**
 * @typedef {Object} DiagnosticReport
 * @property {string} generatedAt
 * @property {string} fileName
 * @property {'pdf' | 'docx' | 'sample'} fileType
 * @property {number} overallScore
 * @property {'pass' | 'warn' | 'fail'} overallStatus
 * @property {'full' | 'structural-only'} scoringMode
 * @property {number} structuralRawScore
 * @property {number} structuralMaxScore
 * @property {CategoryResult[]} categories
 * @property {ExtractedEntities} entities
 * @property {KeywordAnalysis} keywordAnalysis
 * @property {LayoutSummary} layoutSummary
 * @property {ReadingOrderAnomaly[]} readingOrderAnomalies
 * @property {EncodingAnomaly[]} encodingAnomalies
 * @property {string} rawText
 * @property {string} bodyText
 * @property {string} headerFooterText
 */

export {};
