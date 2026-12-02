// ============================================================================
// SKILL NORMALIZER & CANONICAL TAXONOMY — JOBINTEL AI
// Maps raw skill strings and aliases (e.g., "ReactJS", "React.js", "TS", "Postgres")
// to Canonical Skill definitions across multiple industries in Vietnam.
// ============================================================================

import type { SkillCategory } from '@/types/database';

export interface CanonicalSkillDefinition {
  id: string;
  canonicalName: string;
  slug: string;
  category: SkillCategory;
  aliases: string[];
}

export const CANONICAL_SKILLS_DICTIONARY: CanonicalSkillDefinition[] = [
  // IT & Software Engineering
  {
    id: 'sk-typescript',
    canonicalName: 'TypeScript',
    slug: 'typescript',
    category: 'TECHNICAL',
    aliases: ['typescript', 'ts', 'typescript.js'],
  },
  {
    id: 'sk-javascript',
    canonicalName: 'JavaScript',
    slug: 'javascript',
    category: 'TECHNICAL',
    aliases: ['javascript', 'js', 'es6', 'ecmascript'],
  },
  {
    id: 'sk-react',
    canonicalName: 'React',
    slug: 'react',
    category: 'TECHNICAL',
    aliases: ['react', 'reactjs', 'react.js', 'react js'],
  },
  {
    id: 'sk-nextjs',
    canonicalName: 'Next.js',
    slug: 'nextjs',
    category: 'TECHNICAL',
    aliases: ['next.js', 'nextjs', 'next js'],
  },
  {
    id: 'sk-nodejs',
    canonicalName: 'Node.js',
    slug: 'nodejs',
    category: 'TECHNICAL',
    aliases: ['node.js', 'nodejs', 'node js', 'node'],
  },
  {
    id: 'sk-python',
    canonicalName: 'Python',
    slug: 'python',
    category: 'TECHNICAL',
    aliases: ['python', 'python3', 'py'],
  },
  {
    id: 'sk-java',
    canonicalName: 'Java',
    slug: 'java',
    category: 'TECHNICAL',
    aliases: ['java', 'core java', 'java se', 'java ee', 'spring boot', 'java spring'],
  },
  {
    id: 'sk-golang',
    canonicalName: 'Golang',
    slug: 'golang',
    category: 'TECHNICAL',
    aliases: ['golang', 'go', 'go language'],
  },
  {
    id: 'sk-csharp',
    canonicalName: 'C# / .NET',
    slug: 'csharp-dotnet',
    category: 'TECHNICAL',
    aliases: ['c#', '.net', 'dotnet', '.net core', 'asp.net', 'c# .net'],
  },
  {
    id: 'sk-postgresql',
    canonicalName: 'PostgreSQL',
    slug: 'postgresql',
    category: 'TECHNICAL',
    aliases: ['postgresql', 'postgres', 'pg', 'psql'],
  },
  {
    id: 'sk-sql',
    canonicalName: 'SQL',
    slug: 'sql',
    category: 'TECHNICAL',
    aliases: ['sql', 'mysql', 'ms sql', 'sql server', 't-sql'],
  },
  {
    id: 'sk-docker',
    canonicalName: 'Docker',
    slug: 'docker',
    category: 'TOOL',
    aliases: ['docker', 'containerization', 'docker compose'],
  },
  {
    id: 'sk-kubernetes',
    canonicalName: 'Kubernetes',
    slug: 'kubernetes',
    category: 'TOOL',
    aliases: ['kubernetes', 'k8s'],
  },
  {
    id: 'sk-aws',
    canonicalName: 'AWS',
    slug: 'aws',
    category: 'TOOL',
    aliases: ['aws', 'amazon web services', 'aws cloud'],
  },
  {
    id: 'sk-system-design',
    canonicalName: 'System Design',
    slug: 'system-design',
    category: 'TECHNICAL',
    aliases: ['system design', 'microservices', 'distributed systems', 'kiến trúc hệ thống'],
  },
  // Data & AI
  {
    id: 'sk-powerbi',
    canonicalName: 'Power BI',
    slug: 'power-bi',
    category: 'TOOL',
    aliases: ['power bi', 'powerbi', 'dax', 'ms power bi'],
  },
  {
    id: 'sk-data-analysis',
    canonicalName: 'Data Analysis',
    slug: 'data-analysis',
    category: 'DOMAIN',
    aliases: [
      'data analysis',
      'phân tích dữ liệu',
      'data analytics',
      'eda',
      'master data',
      'phân tích số liệu',
      'phân tích chênh lệch',
    ],
  },
  {
    id: 'sk-machine-learning',
    canonicalName: 'Machine Learning',
    slug: 'machine-learning',
    category: 'TECHNICAL',
    aliases: ['machine learning', 'ml', 'deep learning', 'ai/ml'],
  },
  {
    id: 'sk-llm-rag',
    canonicalName: 'LLM & RAG Engineering',
    slug: 'llm-rag',
    category: 'TECHNICAL',
    aliases: ['llm', 'rag', 'generative ai', 'prompt engineering', 'langchain'],
  },
  {
    id: 'sk-excel',
    canonicalName: 'Advanced Excel',
    slug: 'advanced-excel',
    category: 'TOOL',
    aliases: ['excel', 'ms excel', 'advanced excel', 'vba', 'pivot table'],
  },
  {
    id: 'sk-erp-accounting-tools',
    canonicalName: 'Phần mềm Kế toán & ERP (SAP / MISA)',
    slug: 'erp-accounting-tools',
    category: 'TOOL',
    aliases: ['sap erp', 'sap', 'misa', 'bravo', 'fast accounting', 'oracle erp'],
  },
  // Finance, Banking & Accounting
  {
    id: 'sk-financial-modeling',
    canonicalName: 'Financial Modeling',
    slug: 'financial-modeling',
    category: 'DOMAIN',
    aliases: [
      'financial modeling',
      'mô hình tài chính',
      'corporate finance',
      'định giá doanh nghiệp',
      'phân tích dòng tiền',
    ],
  },
  {
    id: 'sk-general-accounting',
    canonicalName: 'Kế toán Tổng hợp',
    slug: 'general-accounting',
    category: 'DOMAIN',
    aliases: [
      'kế toán tổng hợp',
      'báo cáo tài chính',
      'kế toán giá thành',
      'giá thành sản xuất',
      'kế toán kho',
      'kế toán sản xuất',
      'kế toán thuế',
      'hạch toán kế toán',
    ],
  },
  {
    id: 'sk-accounting-vas-ifrs',
    canonicalName: 'Kế toán VAS / IFRS',
    slug: 'accounting-vas-ifrs',
    category: 'DOMAIN',
    aliases: ['vas', 'ifrs', 'chuẩn mực kế toán'],
  },
  {
    id: 'sk-risk-management',
    canonicalName: 'Quản trị Rủi ro (Risk Management)',
    slug: 'risk-management',
    category: 'DOMAIN',
    aliases: ['risk management', 'quản trị rủi ro', 'credit risk', 'basel'],
  },
  // Marketing, Sales & E-Commerce
  {
    id: 'sk-digital-marketing',
    canonicalName: 'Digital Marketing',
    slug: 'digital-marketing',
    category: 'DOMAIN',
    aliases: ['digital marketing', 'performance marketing', 'facebook ads', 'google ads'],
  },
  {
    id: 'sk-seo-sem',
    canonicalName: 'SEO / SEM',
    slug: 'seo-sem',
    category: 'DOMAIN',
    aliases: ['seo', 'sem', 'search engine optimization', 'google analytics', 'ga4'],
  },
  {
    id: 'sk-b2b-sales',
    canonicalName: 'B2B Sales & Account Management',
    slug: 'b2b-sales',
    category: 'DOMAIN',
    aliases: ['b2b sales', 'account management', 'kinh doanh b2b', 'key account'],
  },
  // Operations, Supply Chain & HR
  {
    id: 'sk-supply-chain',
    canonicalName: 'Supply Chain & Logistics',
    slug: 'supply-chain-logistics',
    category: 'DOMAIN',
    aliases: [
      'supply chain',
      'logistics',
      'chuỗi cung ứng',
      'xuất nhập khẩu',
      'procurement',
      'kiểm soát bom',
      'bom',
      'tồn kho',
      'định mức tồn kho',
      'kế hoạch sản xuất',
      'kho vận',
      'vật tư',
    ],
  },
  {
    id: 'sk-project-management',
    canonicalName: 'Project Management (Agile/Scrum)',
    slug: 'project-management',
    category: 'DOMAIN',
    aliases: ['project management', 'quản lý dự án', 'agile', 'scrum', 'pmp', 'jira'],
  },
  // Soft Skills & Languages
  {
    id: 'sk-english-communication',
    canonicalName: 'Tiếng Anh Giao tiếp & Chuyên ngành',
    slug: 'english-communication',
    category: 'LANGUAGE',
    aliases: ['english', 'tiếng anh', 'ielts', 'toeic', 'business english'],
  },
  {
    id: 'sk-problem-solving',
    canonicalName: 'Tư duy Giải quyết Vấn đề (Problem Solving)',
    slug: 'problem-solving',
    category: 'SOFT_SKILL',
    aliases: ['problem solving', 'giải quyết vấn đề', 'critical thinking', 'tư duy phản biện'],
  },
  {
    id: 'sk-stakeholder-management',
    canonicalName: 'Giao tiếp & Quản lý Các bên liên quan',
    slug: 'stakeholder-management',
    category: 'SOFT_SKILL',
    aliases: ['stakeholder management', 'giao tiếp', 'communication', 'teamwork', 'thuyết trình'],
  },
];

// Build O(1) lookup map from normalized alias -> CanonicalSkillDefinition
const ALIAS_LOOKUP_MAP = new Map<string, CanonicalSkillDefinition>();

for (const skill of CANONICAL_SKILLS_DICTIONARY) {
  ALIAS_LOOKUP_MAP.set(skill.canonicalName.toLowerCase(), skill);
  ALIAS_LOOKUP_MAP.set(skill.slug.toLowerCase(), skill);
  for (const alias of skill.aliases) {
    ALIAS_LOOKUP_MAP.set(alias.trim().toLowerCase(), skill);
  }
}

export interface NormalizedSkillMatch {
  skillId: string;
  canonicalName: string;
  slug: string;
  category: SkillCategory;
  rawInput: string;
  isCanonicalMatch: boolean;
}

export function normalizeSkillName(rawSkill: string): NormalizedSkillMatch | null {
  const cleaned = rawSkill
    .trim()
    .replace(/^[•\-*]+/, '')
    .trim();

  if (!cleaned) return null;

  const lookupKey = cleaned.toLowerCase().replace(/\s+/g, ' ');
  const exact = ALIAS_LOOKUP_MAP.get(lookupKey);
  if (exact) {
    return {
      skillId: exact.id,
      canonicalName: exact.canonicalName,
      slug: exact.slug,
      category: exact.category,
      rawInput: cleaned,
      isCanonicalMatch: true,
    };
  }

  // Fallback slug generation for novel domain skills while marking isCanonicalMatch = false
  const slug = lookupKey
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (!slug) return null;

  return {
    skillId: `sk-custom-${slug}`,
    canonicalName: cleaned,
    slug,
    category: 'TECHNICAL',
    rawInput: cleaned,
    isCanonicalMatch: false,
  };
}

export function extractAndNormalizeSkillsFromList(
  rawSkillsInput: string | string[] | null | undefined
): NormalizedSkillMatch[] {
  if (!rawSkillsInput) return [];

  const tokens = Array.isArray(rawSkillsInput)
    ? rawSkillsInput
    : rawSkillsInput.split(/[,;|/\n]+/);

  const seenIds = new Set<string>();
  const results: NormalizedSkillMatch[] = [];

  for (const token of tokens) {
    const normalized = normalizeSkillName(token);
    if (normalized && !seenIds.has(normalized.skillId)) {
      seenIds.add(normalized.skillId);
      results.push(normalized);
    }
  }

  return results;
}
