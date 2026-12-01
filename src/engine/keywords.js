// @ts-check

/**
 * Pure-function keyword normalizer, alias mapper, JD extractor,
 * action-verb analyzer, and impact-metric detector.
 */

/**
 * Canonical skill/concept groups: [canonicalKey, displayLabel, aliases[]]
 * @type {Array<[string, string, string[]]>}
 */
export const SKILL_ALIAS_GROUPS = [
  ['javascript', 'JavaScript', ['javascript', 'js', 'ecmascript', 'es6', 'es2022']],
  ['typescript', 'TypeScript', ['typescript', 'ts']],
  ['python', 'Python', ['python', 'py']],
  ['cpp', 'C++', ['c++', 'cpp']],
  ['csharp', 'C#', ['c#', 'csharp', 'c-sharp']],
  ['dotnet', '.NET', ['.net', 'dotnet', 'asp.net', 'asp.net core']],
  ['java', 'Java', ['java']],
  ['golang', 'Go', ['go', 'golang']],
  ['rust', 'Rust', ['rust', 'rustlang']],
  ['rest', 'REST / RESTful APIs', ['rest', 'restful', 'rest api', 'restful api', 'rest apis', 'restful apis']],
  ['graphql', 'GraphQL', ['graphql']],
  ['nodejs', 'Node.js', ['node.js', 'nodejs', 'node']],
  ['react', 'React', ['react', 'reactjs', 'react.js']],
  ['nextjs', 'Next.js', ['next.js', 'nextjs']],
  ['vuejs', 'Vue.js', ['vue.js', 'vuejs', 'vue']],
  ['angular', 'Angular', ['angular', 'angularjs']],
  ['svelte', 'Svelte', ['svelte', 'sveltekit']],
  ['html', 'HTML5', ['html', 'html5']],
  ['css', 'CSS3', ['css', 'css3']],
  ['tailwind', 'Tailwind CSS', ['tailwind', 'tailwindcss', 'tailwind css']],
  ['postgresql', 'PostgreSQL', ['postgresql', 'postgres']],
  ['mysql', 'MySQL', ['mysql']],
  ['sql', 'SQL', ['sql']],
  ['nosql', 'NoSQL', ['nosql']],
  ['mongodb', 'MongoDB', ['mongodb', 'mongo']],
  ['redis', 'Redis', ['redis']],
  ['kafka', 'Apache Kafka', ['kafka', 'apache kafka']],
  ['kubernetes', 'Kubernetes', ['kubernetes', 'k8s']],
  ['docker', 'Docker', ['docker', 'containers', 'containerization']],
  ['aws', 'AWS', ['aws', 'amazon web services']],
  ['gcp', 'Google Cloud (GCP)', ['gcp', 'google cloud', 'google cloud platform']],
  ['azure', 'Microsoft Azure', ['azure', 'microsoft azure']],
  ['cicd', 'CI/CD', ['ci/cd', 'cicd', 'ci-cd', 'continuous integration', 'continuous delivery']],
  ['terraform', 'Terraform', ['terraform', 'iac', 'infrastructure as code']],
  ['ansible', 'Ansible', ['ansible']],
  ['linux', 'Linux', ['linux', 'unix']],
  ['bash', 'Bash / Shell', ['bash', 'shell scripting', 'shell']],
  ['git', 'Git', ['git', 'github', 'gitlab']],
  ['agile', 'Agile / Scrum', ['agile', 'scrum', 'kanban']],
  ['accessibility', 'Accessibility (a11y / WCAG)', ['accessibility', 'a11y', 'wcag']],
  ['playwright', 'Playwright', ['playwright']],
  ['cypress', 'Cypress', ['cypress']],
  ['jest', 'Jest', ['jest']],
  ['vitest', 'Vitest', ['vitest']],
  ['pytest', 'Pytest', ['pytest']],
  ['junit', 'JUnit', ['junit']],
  ['figma', 'Figma', ['figma']],
  ['ux', 'UX Design', ['ux', 'user experience']],
  ['ui', 'UI Design', ['ui', 'user interface']],
  ['seo', 'SEO', ['seo', 'search engine optimization']],
  ['oauth', 'OAuth / OIDC', ['oauth', 'oauth2', 'oauth 2.0', 'oidc']],
  ['jwt', 'JWT', ['jwt', 'json web token']],
  ['sso', 'SSO', ['sso', 'single sign-on']],
  ['ml', 'Machine Learning', ['machine learning', 'ml']],
  ['ai', 'Artificial Intelligence', ['artificial intelligence', 'ai']],
  ['dl', 'Deep Learning', ['deep learning', 'dl']],
  ['nlp', 'NLP', ['nlp', 'natural language processing']],
  ['llm', 'Large Language Models (LLMs)', ['llm', 'llms', 'large language model', 'large language models']],
  ['microservices', 'Microservices', ['microservices', 'microservice architecture']],
  ['distributed_systems', 'Distributed Systems', ['distributed systems', 'distributed architecture']],
  ['system_design', 'System Design', ['system design', 'architecture design']],
  ['design_systems', 'Design Systems', ['design systems', 'design system', 'component library']],
  ['unit_testing', 'Unit Testing', ['unit testing', 'unit tests']],
  ['e2e_testing', 'E2E Testing', ['e2e testing', 'end-to-end testing', 'end to end testing']],
  ['data_analysis', 'Data Analysis', ['data analysis', 'data analytics']],
  ['product_management', 'Product Management', ['product management', 'product roadmap']],
  ['project_management', 'Project Management', ['project management']],
  ['stakeholder_management', 'Stakeholder Management', ['stakeholder management', 'cross-functional']],
  ['fastapi', 'FastAPI', ['fastapi']],
  ['django', 'Django', ['django']],
  ['flask', 'Flask', ['flask']],
  ['express', 'Express.js', ['express', 'express.js', 'expressjs']],
  ['spring', 'Spring Boot', ['spring boot', 'spring']],
  ['pandas', 'Pandas', ['pandas']],
  ['numpy', 'NumPy', ['numpy']],
  ['pytorch', 'PyTorch', ['pytorch']],
  ['tensorflow', 'TensorFlow', ['tensorflow']],
  ['spark', 'Apache Spark', ['spark', 'apache spark', 'pyspark']],
  ['airflow', 'Apache Airflow', ['airflow', 'apache airflow']],
  ['dbt', 'dbt', ['dbt']],
  ['snowflake', 'Snowflake', ['snowflake']],
  ['tableau', 'Tableau', ['tableau']],
  ['powerbi', 'Power BI', ['power bi', 'powerbi']],
  ['observability', 'Observability / Monitoring', ['observability', 'datadog', 'prometheus', 'grafana', 'opentelemetry']],
  ['security', 'Application Security', ['application security', 'appsec', 'owasp']],
  ['performance', 'Web Performance', ['web performance', 'core web vitals', 'lighthouse']],
];

/** @type {Map<string, { canonical: string, display: string, aliases: string[] }>} */
const ALIAS_TO_GROUP = new Map();
/** @type {Map<string, { canonical: string, display: string, aliases: string[] }>} */
const CANONICAL_TO_GROUP = new Map();

for (const [canonical, display, aliases] of SKILL_ALIAS_GROUPS) {
  const group = { canonical, display, aliases };
  CANONICAL_TO_GROUP.set(canonical, group);
  for (const alias of aliases) {
    ALIAS_TO_GROUP.set(alias.toLowerCase(), group);
  }
}

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'being', 'by', 'can', 'could', 'do', 'does',
  'for', 'from', 'had', 'has', 'have', 'he', 'her', 'here', 'his', 'how', 'i', 'if', 'in', 'into',
  'is', 'it', 'its', 'may', 'might', 'more', 'most', 'must', 'my', 'no', 'not', 'of', 'on', 'or',
  'our', 'out', 'over', 'per', 'she', 'should', 'so', 'some', 'such', 'than', 'that', 'the', 'their',
  'them', 'then', 'there', 'these', 'they', 'this', 'those', 'through', 'to', 'under', 'up', 'us',
  'use', 'using', 'very', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'while', 'who',
  'will', 'with', 'within', 'without', 'would', 'you', 'your',
  // Recruiting & JD boilerplate
  'about', 'ability', 'across', 'all', 'also', 'apply', 'around', 'background', 'based', 'benefits',
  'best', 'better', 'bonus', 'build', 'building', 'candidates', 'career', 'collaborate', 'company',
  'compensation', 'competitive', 'create', 'culture', 'day', 'degree', 'demonstrated', 'description',
  'develop', 'developer', 'developing', 'diverse', 'diversity', 'duties', 'dynamic', 'effective',
  'employee', 'employees', 'employer', 'employment', 'engineer', 'engineering', 'environment', 'equal',
  'etc', 'every', 'excellent', 'experience', 'experienced', 'fast', 'flexible', 'full', 'good',
  'great', 'grow', 'growth', 'help', 'high', 'highly', 'hiring', 'hybrid', 'ideal', 'impact',
  'include', 'including', 'inclusive', 'individual', 'industry', 'join', 'job', 'key', 'knowledge',
  'large', 'lead', 'leading', 'learn', 'level', 'like', 'looking', 'make', 'manage', 'manager',
  'member', 'members', 'minimum', 'mission', 'modern', 'motivated', 'multiple', 'need', 'needs',
  'new', 'next', 'office', 'one', 'open', 'opportunity', 'organization', 'other', 'own', 'part',
  'passion', 'passionate', 'people', 'plus', 'position', 'preferred', 'problem', 'problems',
  'process', 'product', 'products', 'proficiency', 'proficient', 'proven', 'qualifications',
  'qualified', 'quality', 'range', 'related', 'remote', 'require', 'required', 'requirements',
  'responsibilities', 'responsibility', 'role', 'salary', 'scale', 'seeking', 'senior', 'services',
  'share', 'skills', 'solutions', 'solving', 'staff', 'status', 'strong', 'success', 'successful',
  'support', 'team', 'teams', 'technical', 'technologies', 'technology', 'time', 'tools', 'top',
  'understand', 'understanding', 'user', 'users', 'values', 'various', 'vision', 'want', 'way',
  'well', 'who', 'work', 'working', 'world', 'write', 'writing', 'year', 'years',
]);

/**
 * Strong resume action verbs (~120 entries).
 */
export const STRONG_ACTION_VERBS = [
  'accelerated', 'achieved', 'administered', 'advocated', 'analyzed', 'architected', 'assessed',
  'automated', 'balanced', 'benchmarked', 'boosted', 'built', 'centralized', 'championed',
  'collaborated', 'consolidated', 'constructed', 'converted', 'coordinated', 'created', 'cultivated',
  'customized', 'debugged', 'decreased', 'defined', 'delivered', 'deployed', 'designed',
  'developed', 'devised', 'diagnosed', 'directed', 'discovered', 'documented', 'doubled', 'drove',
  'eliminated', 'enabled', 'enforced', 'engineered', 'enhanced', 'established', 'evaluated',
  'executed', 'expanded', 'expedited', 'extracted', 'facilitated', 'forecasted', 'formalized',
  'formulated', 'founded', 'generated', 'governed', 'guided', 'halved', 'hardened', 'headed',
  'identified', 'implemented', 'improved', 'increased', 'influenced', 'initiated', 'innovated',
  'inspected', 'installed', 'instituted', 'integrated', 'introduced', 'invented', 'investigated',
  'launched', 'led', 'leveraged', 'lowered', 'maintained', 'managed', 'mapped', 'maximized',
  'mentored', 'migrated', 'minimized', 'modernized', 'monitored', 'negotiated', 'normalized',
  'operated', 'optimized', 'orchestrated', 'organized', 'outperformed', 'overhauled', 'oversaw',
  'partnered', 'patented', 'performed', 'pioneered', 'planned', 'prepared', 'presented',
  'prevented', 'prioritized', 'processed', 'produced', 'programmed', 'projected', 'promoted',
  'proposed', 'prototyped', 'published', 'quantified', 're-architected', 'rebuilt', 'reconciled',
  'redesigned', 'reduced', 'reengineered', 'refactored', 'refined', 'remediated', 'replaced',
  'reported', 'researched', 'resolved', 'restructured', 'revamped', 'reviewed', 'scaled',
  'scheduled', 'secured', 'shaped', 'simplified', 'simulated', 'solved', 'spearheaded',
  'standardized', 'streamlined', 'strengthened', 'structured', 'supervised', 'supported',
  'surpassed', 'sustained', 'synthesized', 'tested', 'trained', 'transformed', 'tripled',
  'troubleshot', 'unified', 'upgraded', 'validated', 'verified', 'visualized',
];

const ACTION_VERB_SET = new Set(STRONG_ACTION_VERBS);

/**
 * Normalizes text for consistent keyword matching without stripping technical punctuation (`+`, `#`, `.`, `/`).
 * @param {string} text
 * @returns {string}
 */
export function normalizeTextForMatching(text) {
  return (text || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u00A0/g, ' ')
    .toLowerCase();
}

/**
 * Escapes regex metacharacters.
 * @param {string} value
 * @returns {string}
 */
function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Builds a boundary-safe regex for technical tokens like C++, C#, .NET, CI/CD, Node.js.
 * @param {string} phrase
 * @returns {RegExp}
 */
function buildTermRegex(phrase) {
  const escaped = escapeRegex(phrase.trim()).replace(/\s+/g, '\\s+');
  return new RegExp(`(?<![a-z0-9_+#.])${escaped}(?![a-z0-9_+#.])`, 'gi');
}

/**
 * Maps a raw term to its canonical form and display label.
 * @param {string} term
 * @returns {{ canonical: string, display: string, aliases: string[] }}
 */
export function canonicalizeTerm(term) {
  const norm = normalizeTextForMatching(term).trim().replace(/^[,.;:()\[\]]+|[,.;:()\[\]]+$/g, '');
  const group = ALIAS_TO_GROUP.get(norm);
  if (group) {
    return group;
  }
  return {
    canonical: norm,
    display: term.trim(),
    aliases: [norm],
  };
}

/**
 * Extracts high-signal technical & domain keywords from a Job Description.
 * @param {string} jdText
 * @returns {Array<{ canonical: string, display: string, aliases: string[], jdCount: number, weight: number }>}
 */
export function extractJdKeywords(jdText) {
  const normalized = normalizeTextForMatching(jdText);
  if (!normalized.trim()) return [];

  /** @type {Map<string, { canonical: string, display: string, aliases: string[], jdCount: number, weight: number }>} */
  const found = new Map();

  // 1. Match all known canonical skill/tool alias groups first (including multi-word & punctuation skills)
  for (const group of CANONICAL_TO_GROUP.values()) {
    let totalCount = 0;
    for (const alias of group.aliases) {
      // Avoid matching bare "go" unless uppercase "Go" or "Golang" appeared in original text
      if (alias === 'go') {
        const goMatches = (jdText || '').match(/(?<![A-Za-z0-9_+#.])Go(?![A-Za-z0-9_+#.])/g);
        if (goMatches) totalCount += goMatches.length;
        continue;
      }
      if (alias === 'ai' || alias === 'ml' || alias === 'ui' || alias === 'ux') {
        const re = buildTermRegex(alias);
        const matches = normalized.match(re);
        if (matches) totalCount += matches.length;
        continue;
      }
      const re = buildTermRegex(alias);
      const matches = normalized.match(re);
      if (matches) totalCount += matches.length;
    }
    if (totalCount > 0) {
      found.set(group.canonical, {
        canonical: group.canonical,
        display: group.display,
        aliases: group.aliases,
        jdCount: totalCount,
        weight: 2.0 + Math.min(2, totalCount * 0.4),
      });
    }
  }

  // 2. Extract additional high-signal single/hyphenated/slash tokens not already covered by known groups
  const tokenRe = /[a-z0-9][a-z0-9+#./-]{1,32}/g;
  /** @type {Map<string, { count: number, original: string }>} */
  const tokenFreq = new Map();
  let match;
  while ((match = tokenRe.exec(normalized)) !== null) {
    let tok = match[0].replace(/^[./-]+|[./-]+$/g, '');
    if (tok.length < 2) continue;
    if (/^\d+$/.test(tok)) continue;
    if (STOP_WORDS.has(tok)) continue;
    if (ALIAS_TO_GROUP.has(tok)) continue;
    // Skip pure years or common numbers like 3+ or 5+
    if (/^\d+\+?$/.test(tok)) continue;

    const existing = tokenFreq.get(tok);
    if (existing) {
      existing.count += 1;
    } else {
      tokenFreq.set(tok, { count: 1, original: tok });
    }
  }

  // Keep domain-meaningful non-alias tokens (either repeated >= 2x or containing tech punctuation/uppercase in JD)
  const rawWords = jdText || '';
  for (const [tok, info] of tokenFreq.entries()) {
    const hasTechShape = /[+#./]/.test(tok) || new RegExp(`(?<![A-Za-z])${escapeRegex(tok).toUpperCase()}(?![A-Za-z])`).test(rawWords);
    const isFrequent = info.count >= 2;
    if (!hasTechShape && !isFrequent && tok.length < 5) continue;
    if (!hasTechShape && !isFrequent) continue;

    if (!found.has(tok)) {
      found.set(tok, {
        canonical: tok,
        display: hasTechShape && tok.length <= 6 ? tok.toUpperCase() : tok,
        aliases: [tok],
        jdCount: info.count,
        weight: 1.0 + Math.min(1.5, info.count * 0.35),
      });
    }
  }

  return Array.from(found.values())
    .sort((a, b) => b.weight - a.weight || b.jdCount - a.jdCount || a.display.localeCompare(b.display))
    .slice(0, 35);
}

/**
 * Matches extracted JD keywords against CV text using canonical aliases.
 * @param {Array<{ canonical: string, display: string, aliases: string[], jdCount: number, weight: number }>} jdKeywords
 * @param {string} cvText
 * @returns {import('../types.js').KeywordAnalysis}
 */
export function matchKeywordsAgainstCv(jdKeywords, cvText) {
  if (!jdKeywords || jdKeywords.length === 0) {
    return {
      jdProvided: false,
      totalJdKeywords: 0,
      matched: [],
      missing: [],
      overlapRatio: 0,
    };
  }

  const normalizedCv = normalizeTextForMatching(cvText);
  /** @type {import('../types.js').MatchedKeyword[]} */
  const matched = [];
  /** @type {import('../types.js').MissingKeyword[]} */
  const missing = [];

  let matchedWeight = 0;
  let totalWeight = 0;

  for (const kw of jdKeywords) {
    totalWeight += kw.weight;
    /** @type {string[]} */
    const matchedAs = [];
    let cvCount = 0;

    for (const alias of kw.aliases) {
      if (alias === 'go') {
        const goMatches = (cvText || '').match(/(?<![A-Za-z0-9_+#.])Go(?![A-Za-z0-9_+#.])/g);
        if (goMatches && goMatches.length > 0) {
          cvCount += goMatches.length;
          matchedAs.push('Go');
        }
        continue;
      }
      const re = buildTermRegex(alias);
      const hits = normalizedCv.match(re);
      if (hits && hits.length > 0) {
        cvCount += hits.length;
        matchedAs.push(hits[0]);
      }
    }

    if (cvCount > 0) {
      matchedWeight += kw.weight;
      matched.push({
        canonical: kw.canonical,
        display: kw.display,
        matchedAs: Array.from(new Set(matchedAs)),
        jdCount: kw.jdCount,
        cvCount,
      });
    } else {
      missing.push({
        canonical: kw.canonical,
        display: kw.display,
        jdCount: kw.jdCount,
        weight: kw.weight,
      });
    }
  }

  return {
    jdProvided: true,
    totalJdKeywords: jdKeywords.length,
    matched,
    missing,
    overlapRatio: totalWeight > 0 ? matchedWeight / totalWeight : 0,
  };
}

/**
 * Scans CV text for recognized technical skills even when no JD is provided.
 * @param {string} cvText
 * @returns {string[]}
 */
export function extractKnownSkillsFromCv(cvText) {
  const normalized = normalizeTextForMatching(cvText);
  /** @type {string[]} */
  const found = [];

  for (const group of CANONICAL_TO_GROUP.values()) {
    for (const alias of group.aliases) {
      if (alias === 'go') {
        if (/(?<![A-Za-z0-9_+#.])Go(?![A-Za-z0-9_+#.])/.test(cvText || '')) {
          found.push(group.display);
          break;
        }
        continue;
      }
      if (buildTermRegex(alias).test(normalized)) {
        found.push(group.display);
        break;
      }
    }
  }
  return found;
}

/**
 * Finds character offset ranges in rawText for matched JD keywords (for Raw View Inspector).
 * @param {string} rawText
 * @param {import('../types.js').MatchedKeyword[]} matchedKeywords
 * @returns {Array<{ startOffset: number, endOffset: number, label: string }>}
 */
export function findMatchedKeywordSpans(rawText, matchedKeywords) {
  if (!rawText || !matchedKeywords || matchedKeywords.length === 0) return [];
  const lower = normalizeTextForMatching(rawText);
  /** @type {Array<{ startOffset: number, endOffset: number, label: string }>} */
  const spans = [];

  for (const kw of matchedKeywords) {
    const group = CANONICAL_TO_GROUP.get(kw.canonical);
    const aliases = group ? group.aliases : [kw.canonical];
    for (const alias of aliases) {
      if (alias === 'go') {
        const re = /(?<![A-Za-z0-9_+#.])Go(?![A-Za-z0-9_+#.])/g;
        let m;
        while ((m = re.exec(rawText)) !== null) {
          spans.push({ startOffset: m.index, endOffset: m.index + m[0].length, label: kw.display });
        }
        continue;
      }
      const re = buildTermRegex(alias);
      let m;
      while ((m = re.exec(lower)) !== null) {
        spans.push({ startOffset: m.index, endOffset: m.index + m[0].length, label: kw.display });
      }
    }
  }
  return spans;
}

/**
 * Analyzes experience bullets for strong action verbs and quantified impact metrics.
 * @param {string} cvText
 * @returns {{ actionVerbs: string[], metrics: string[], bulletCount: number }}
 */
export function analyzeActionVerbsAndMetrics(cvText) {
  const lines = (cvText || '').split(/\r?\n/);
  /** @type {Set<string>} */
  const verbsFound = new Set();
  /** @type {Set<string>} */
  const metricsFound = new Set();
  let bulletCount = 0;

  const metricRe =
    /(?:[$€£]\s?\d+(?:[.,]\d+)?(?:\s?[kKmMbB])?\+?|\b\d+(?:\.\d+)?%|\b\d+(?:\.\d+)?x\b|\b\d{1,3}(?:,\d{3})+\+?|\b\d+\s?(?:k|m|b)\+?\b|\b\d+(?:\.\d+)?\s?(?:ms|sec|seconds|mins|minutes|hours|hrs|days|rps|qps|tps)\b)/gi;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const isBullet = /^[•\-\*▪◦–—]\s+/.test(trimmed);
    if (isBullet) bulletCount += 1;

    // Strip bullet marker and check leading verb or strong verb anywhere near line start
    const clean = trimmed.replace(/^[•\-\*▪◦–—]+\s*/, '');
    const words = clean.toLowerCase().split(/\s+/).slice(0, 4);
    for (const w of words) {
      const normalizedWord = w.replace(/[^a-z-]/g, '');
      if (ACTION_VERB_SET.has(normalizedWord)) {
        verbsFound.add(normalizedWord);
        break;
      }
    }

    // Ignore pure years (e.g. 2020-2024) by matching only explicit impact metrics
    const mHits = clean.match(metricRe);
    if (mHits) {
      for (const hit of mHits) {
        // Avoid matching bare 4-digit years like "2023" unless formatted as currency/metric
        if (/^\d{4}$/.test(hit.trim())) continue;
        metricsFound.add(hit.trim());
      }
    }
  }

  return {
    actionVerbs: Array.from(verbsFound),
    metrics: Array.from(metricsFound),
    bulletCount,
  };
}
