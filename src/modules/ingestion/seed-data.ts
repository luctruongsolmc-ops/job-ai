// ============================================================================
// MULTI-INDUSTRY VIETNAM LABOR MARKET SEED DATASET — JOBINTEL AI
// Rule 7 Compliance: Explicitly tagged with dataTier = 'SAMPLE' so the UI
// displays [SAMPLE DATA] badges clearly and never misleads users.
// Covers IT, Data/AI, Finance & Banking, Digital Marketing, Supply Chain/Manufacturing.
// ============================================================================

import type { RawJobImportRow } from '@/modules/ingestion/csv-parser';

export interface IndustryTaxonomySeed {
  id: string;
  slug: string;
  nameVi: string;
  nameEn: string;
}

export interface JobCategoryTaxonomySeed {
  value: string;
  labelVi: string;
}

export const SEED_INDUSTRIES: IndustryTaxonomySeed[] = [
  {
    id: 'ind-it-software',
    slug: 'information-technology',
    nameVi: 'Công nghệ thông tin & Phần mềm',
    nameEn: 'Information Technology & Software',
  },
  {
    id: 'ind-accounting-audit',
    slug: 'accounting-auditing',
    nameVi: 'Kế toán, Kiểm toán & Thuế',
    nameEn: 'Accounting, Auditing & Tax',
  },
  {
    id: 'ind-sales-business',
    slug: 'sales-business',
    nameVi: 'Kinh doanh, Bán hàng & Phát triển Thị trường',
    nameEn: 'Sales & Business Development',
  },
  {
    id: 'ind-banking-finance',
    slug: 'banking-finance',
    nameVi: 'Tài chính - Ngân hàng & Đầu tư',
    nameEn: 'Banking, Finance & Investment',
  },
  {
    id: 'ind-marketing-ecommerce',
    slug: 'marketing-ecommerce',
    nameVi: 'Marketing, Truyền thông & Thương mại điện tử',
    nameEn: 'Marketing & E-Commerce',
  },
  {
    id: 'ind-manufacturing-logistics',
    slug: 'manufacturing-logistics',
    nameVi: 'Sản xuất, Chuỗi cung ứng & Logistics',
    nameEn: 'Manufacturing & Supply Chain',
  },
  {
    id: 'ind-hr-admin',
    slug: 'hr-admin-legal',
    nameVi: 'Nhân sự, Hành chính & Pháp chế',
    nameEn: 'HR, Administration & Legal',
  },
  {
    id: 'ind-construction-realestate',
    slug: 'construction-real-estate',
    nameVi: 'Xây dựng, Kiến trúc & Bất động sản',
    nameEn: 'Construction, Architecture & Real Estate',
  },
  {
    id: 'ind-customer-operations',
    slug: 'customer-service-operations',
    nameVi: 'Dịch vụ Khách hàng & Vận hành',
    nameEn: 'Customer Service & Operations',
  },
  {
    id: 'ind-education-healthcare',
    slug: 'education-healthcare',
    nameVi: 'Giáo dục, Y tế & Dịch vụ Chuyên môn',
    nameEn: 'Education, Healthcare & Professional Services',
  },
];

export const SEED_JOB_CATEGORIES: JobCategoryTaxonomySeed[] = [
  {
    value: 'Accounting & Auditing',
    labelVi: 'Kế toán & Kiểm toán (Accounting & Auditing)',
  },
  {
    value: 'Sales & Business Development',
    labelVi: 'Kinh doanh & Bán hàng (Sales & Business)',
  },
  {
    value: 'Finance & Accounting',
    labelVi: 'Tài chính & Ngân hàng (Finance & Banking)',
  },
  {
    value: 'Marketing & Growth',
    labelVi: 'Marketing & Truyền thông (Marketing & Growth)',
  },
  {
    value: 'Supply Chain & Operations',
    labelVi: 'Sản xuất, Vật tư & Chuỗi cung ứng (Supply Chain)',
  },
  {
    value: 'Software Engineering',
    labelVi: 'Phát triển Phần mềm (Software Engineering)',
  },
  {
    value: 'Data & AI',
    labelVi: 'Dữ liệu & Trí tuệ Nhân tạo (Data & AI)',
  },
  {
    value: 'Product & Project Management',
    labelVi: 'Quản lý Dự án & Sản phẩm (Product & PM)',
  },
  {
    value: 'HR & Administration',
    labelVi: 'Nhân sự, Hành chính & Pháp chế (HR & Admin)',
  },
  {
    value: 'Engineering & Construction',
    labelVi: 'Kỹ thuật, Xây dựng & Cơ điện (Engineering)',
  },
  {
    value: 'Customer Service & Operations',
    labelVi: 'Dịch vụ Khách hàng & Vận hành (Customer Service)',
  },
];

export const VIETNAM_SAMPLE_JOB_SEED: RawJobImportRow[] = [
  {
    externalId: 'SAMPLE-VN-001',
    title: 'Senior Full-stack Engineer (Next.js / TypeScript / Node.js)',
    companyName: 'VNG Cloud Technology',
    industry: 'Công nghệ thông tin & Phần mềm',
    category: 'Software Engineering',
    location: 'Quận 7, TP. Hồ Chí Minh',
    workMode: 'HYBRID',
    salary: '38 - 55 triệu VNĐ (GROSS)',
    experienceYears: 4,
    seniority: 'SENIOR',
    educationLevel: 'BACHELOR',
    employmentType: 'FULL_TIME',
    skills: 'TypeScript, React, Next.js, Node.js, PostgreSQL, Docker, System Design',
    description:
      'Phát triển và tối ưu hóa nền tảng Cloud Dashboard và hệ thống quản trị hạ tầng quy mô lớn phục vụ doanh nghiệp tại Việt Nam. Thiết kế kiến trúc Modular Monolith và Microservices có khả năng chịu tải cao.',
    requirements:
      'Từ 4 năm kinh nghiệm phát triển Full-stack với TypeScript, React/Next.js và Node.js. Thành thạo thiết kế cơ sở dữ liệu PostgreSQL, tối ưu hóa truy vấn và bảo mật ứng dụng web.',
    benefits:
      'Lương tháng 13 + thưởng hiệu quả dự án, bảo hiểm sức khỏe cao cấp, hỗ trợ làm việc Hybrid 2 ngày/tuần.',
    postedDate: '2026-11-22T09:00:00Z',
    originalUrl: 'https://careers.example.vn/jobs/sample-vn-001',
    sourceName: 'SAMPLE_SEED',
  },
  {
    externalId: 'SAMPLE-VN-002',
    title: 'Backend Software Engineer (Golang / Microservices)',
    companyName: 'MoMo Financial Technology',
    industry: 'Công nghệ thông tin & Phần mềm',
    category: 'Software Engineering',
    location: 'Quận 7, TP.HCM',
    workMode: 'ONSITE',
    salary: '30 - 45 triệu (GROSS)',
    experienceYears: 3,
    seniority: 'MIDDLE',
    educationLevel: 'BACHELOR',
    employmentType: 'FULL_TIME',
    skills: 'Golang, PostgreSQL, Docker, Kubernetes, System Design, SQL',
    description:
      'Xây dựng các dịch vụ thanh toán lõi và hệ thống xử lý giao dịch thời gian thực với độ trễ thấp cho hàng chục triệu người dùng tại Việt Nam.',
    requirements:
      'Có ít nhất 3 năm kinh nghiệm lập trình Backend, ưu tiên thành thạo Golang hoặc Java. Hiểu biết sâu về PostgreSQL, Redis, Message Queue và kiến trúc phân tán.',
    benefits:
      'Gói thu nhập 15-16 tháng lương/năm, khám sức khỏe định kỳ, ngân sách đào tạo chứng chỉ quốc tế.',
    postedDate: '2026-11-23T08:30:00Z',
    originalUrl: 'https://careers.example.vn/jobs/sample-vn-002',
    sourceName: 'SAMPLE_SEED',
  },
  {
    externalId: 'SAMPLE-VN-003',
    title: 'AI / Machine Learning Engineer (LLM & RAG Platform)',
    companyName: 'FPT Smart Cloud',
    industry: 'Công nghệ thông tin & Phần mềm',
    category: 'Data & AI',
    location: 'Cầu Giấy, Hà Nội',
    workMode: 'HYBRID',
    salary: '$1,800 - $2,800/tháng (GROSS)',
    experienceYears: 3,
    seniority: 'SENIOR',
    educationLevel: 'BACHELOR',
    employmentType: 'FULL_TIME',
    skills: 'Python, LLM & RAG Engineering, Machine Learning, PostgreSQL, Docker, Tiếng Anh Giao tiếp & Chuyên ngành',
    description:
      'Nghiên cứu và triển khai các hệ thống AI Agent, Structured Extraction và Retrieval-Augmented Generation (RAG) phục vụ khách hàng doanh nghiệp tại Việt Nam và khu vực APAC.',
    requirements:
      'Thành thạo Python, có kinh nghiệm thực chiến với LLM APIs, Vector Database, đánh giá chống ảo giác (Zero-Hallucination Evaluation) và triển khai dịch vụ AI trên Docker/Kubernetes.',
    benefits:
      'Lương cạnh tranh theo chuẩn quốc tế, hỗ trợ chi phí GPU nghiên cứu và hội thảo khoa học.',
    postedDate: '2026-11-24T10:15:00Z',
    originalUrl: 'https://careers.example.vn/jobs/sample-vn-003',
    sourceName: 'SAMPLE_SEED',
  },
  {
    externalId: 'SAMPLE-VN-004',
    title: 'Business Intelligence & Data Analyst (Power BI / SQL)',
    companyName: 'Techcombank Digital Banking',
    industry: 'Tài chính - Ngân hàng & Đầu tư',
    category: 'Data & AI',
    location: 'Ba Đình, Hà Nội',
    workMode: 'ONSITE',
    salary: '24 - 36 triệu VNĐ (GROSS)',
    experienceYears: 2,
    seniority: 'MIDDLE',
    educationLevel: 'BACHELOR',
    employmentType: 'FULL_TIME',
    skills: 'SQL, Power BI, Data Analysis, Python, Advanced Excel, Tư duy Giải quyết Vấn đề (Problem Solving)',
    description:
      'Xây dựng hệ thống báo cáo quản trị tự động (BI Dashboards), phân tích hành vi khách hàng ngân hàng số và đo lường hiệu quả danh mục sản phẩm tín dụng.',
    requirements:
      'Tối thiểu 2 năm kinh nghiệm Data Analyst hoặc BI. Truy vấn SQL thành thạo, thiết kế mô hình dữ liệu chuẩn trên Power BI (DAX) và kỹ năng trình bày báo cáo với các bên liên quan.',
    benefits:
      'Thưởng hiệu quả kinh doanh 3-5 tháng lương, ưu đãi lãi suất vay CBNV, bảo hiểm Techcare.',
    postedDate: '2026-11-21T07:00:00Z',
    originalUrl: 'https://careers.example.vn/jobs/sample-vn-004',
    sourceName: 'SAMPLE_SEED',
  },
  {
    externalId: 'SAMPLE-VN-005',
    title: 'Fresher Frontend Web Developer (React / TypeScript)',
    companyName: 'KMS Technology Vietnam',
    industry: 'Công nghệ thông tin & Phần mềm',
    category: 'Software Engineering',
    location: 'Tân Bình, TP. Hồ Chí Minh',
    workMode: 'ONSITE',
    salary: '12 - 17 triệu VNĐ (GROSS)',
    experienceYears: 0.5,
    seniority: 'FRESHER',
    educationLevel: 'BACHELOR',
    employmentType: 'FULL_TIME',
    skills: 'TypeScript, JavaScript, React, Next.js, Tiếng Anh Giao tiếp & Chuyên ngành',
    description:
      'Tham gia phát triển giao diện ứng dụng SaaS hiện đại dưới sự hướng dẫn trực tiếp của Senior/Principal Engineers. Áp dụng quy trình kiểm thử tự động và tiêu chuẩn mã nguồn TypeScript strict.',
    requirements:
      'Sinh viên mới tốt nghiệp chuyên ngành CNTT/Khoa học máy tính. Nắm vững nền tảng JavaScript/TypeScript, React, HTML/CSS và giao tiếp tiếng Anh tốt.',
    benefits:
      'Chương trình đào tạo Fresher bài bản 3 tháng hưởng nguyên lương, lộ trình đánh giá tăng lương 2 lần/năm.',
    postedDate: '2026-11-24T14:00:00Z',
    originalUrl: 'https://careers.example.vn/jobs/sample-vn-005',
    sourceName: 'SAMPLE_SEED',
  },
  {
    externalId: 'SAMPLE-VN-006',
    title: 'Chuyên viên Phân tích Tài chính & Đầu tư (Corporate Finance Analyst)',
    companyName: 'VinaCapital Investment Group',
    industry: 'Tài chính - Ngân hàng & Đầu tư',
    category: 'Finance & Accounting',
    location: 'Quận 1, TP. Hồ Chí Minh',
    workMode: 'ONSITE',
    salary: '28 - 42 triệu VNĐ (GROSS)',
    experienceYears: 3,
    seniority: 'MIDDLE',
    educationLevel: 'BACHELOR',
    employmentType: 'FULL_TIME',
    skills: 'Financial Modeling, Kế toán VAS / IFRS, Advanced Excel, Quản trị Rủi ro (Risk Management), Tiếng Anh Giao tiếp & Chuyên ngành',
    description:
      'Xây dựng mô hình tài chính (Financial Modeling), thẩm định hiệu quả dự án đầu tư, phân tích báo cáo tài chính theo chuẩn VAS/IFRS và lập báo cáo định giá doanh nghiệp.',
    requirements:
      'Tốt nghiệp Đại học chuyên ngành Tài chính, Ngân hàng, Kiểm toán. Có từ 3 năm kinh nghiệm phân tích tài chính hoặc Big4 Audit. Ưu tiên ứng viên đang theo học hoặc có chứng chỉ CFA.',
    benefits:
      'Thưởng hiệu quả quỹ đầu tư hấp dẫn, bảo hiểm sức khỏe quốc tế cho bản thân và gia đình.',
    postedDate: '2026-11-20T09:00:00Z',
    originalUrl: 'https://careers.example.vn/jobs/sample-vn-006',
    sourceName: 'SAMPLE_SEED',
  },
  {
    externalId: 'SAMPLE-VN-007',
    title: 'Chuyên viên Quản trị Rủi ro Tín dụng (Credit Risk Specialist)',
    companyName: 'ACB Commercial Bank',
    industry: 'Tài chính - Ngân hàng & Đầu tư',
    category: 'Finance & Accounting',
    location: 'Quận 3, TP.HCM',
    workMode: 'ONSITE',
    salary: '22 - 32 triệu VNĐ (GROSS)',
    experienceYears: 2,
    seniority: 'JUNIOR',
    educationLevel: 'BACHELOR',
    employmentType: 'FULL_TIME',
    skills: 'Quản trị Rủi ro (Risk Management), SQL, Data Analysis, Advanced Excel, Financial Modeling',
    description:
      'Phân tích danh mục tín dụng bán lẻ và SME, giám sát các chỉ số cảnh báo sớm và xây dựng mô hình chấm điểm tín dụng dựa trên dữ liệu lịch sử.',
    requirements:
      'Tối thiểu 2 năm kinh nghiệm trong lĩnh vực quản trị rủi ro ngân hàng hoặc phân tích dữ liệu tài chính. Thành thạo SQL và Excel nâng cao.',
    benefits:
      'Chế độ phúc lợi ngân hàng đầy đủ, thưởng lễ tết và hoàn thành KPI năm.',
    postedDate: '2026-11-19T11:00:00Z',
    originalUrl: 'https://careers.example.vn/jobs/sample-vn-007',
    sourceName: 'SAMPLE_SEED',
  },
  {
    externalId: 'SAMPLE-VN-008',
    title: 'Performance Digital Marketing Manager (E-Commerce Growth)',
    companyName: 'Shopee Vietnam',
    industry: 'Marketing, Truyền thông & Thương mại điện tử',
    category: 'Marketing & Growth',
    location: 'Quận 1, TP. Hồ Chí Minh',
    workMode: 'HYBRID',
    salary: '35 - 50 triệu VNĐ (GROSS)',
    experienceYears: 4,
    seniority: 'MANAGER',
    educationLevel: 'BACHELOR',
    employmentType: 'FULL_TIME',
    skills: 'Digital Marketing, SEO / SEM, Data Analysis, Advanced Excel, Project Management (Agile/Scrum), Giao tiếp & Quản lý Các bên liên quan',
    description:
      'Hoạch định và điều phối ngân sách các chiến dịch Performance Marketing đa kênh nhằm tối ưu hóa ROAS, CAC và tăng trưởng người dùng cho các kỳ Mega Campaign.',
    requirements:
      'Từ 4 năm kinh nghiệm quản lý Performance Marketing quy mô lớn trong ngành E-Commerce hoặc FMCG. Tư duy phân tích dữ liệu sắc bén và khả năng dẫn dắt đội ngũ.',
    benefits:
      'Lương tháng 13, thưởng hiệu suất chiến dịch, phụ cấp ăn trưa và thiết bị làm việc hiện đại.',
    postedDate: '2026-11-23T15:30:00Z',
    originalUrl: 'https://careers.example.vn/jobs/sample-vn-008',
    sourceName: 'SAMPLE_SEED',
  },
  {
    externalId: 'SAMPLE-VN-009',
    title: 'Supply Chain & Logistics Coordinator',
    companyName: 'Samsung Electronics Vietnam Complex',
    industry: 'Sản xuất, Chuỗi cung ứng & Logistics',
    category: 'Supply Chain & Operations',
    location: 'Yên Phong, Bắc Ninh',
    workMode: 'ONSITE',
    salary: '18 - 26 triệu VNĐ (GROSS)',
    experienceYears: 2,
    seniority: 'JUNIOR',
    educationLevel: 'BACHELOR',
    employmentType: 'FULL_TIME',
    skills: 'Supply Chain & Logistics, Advanced Excel, Project Management (Agile/Scrum), Tiếng Anh Giao tiếp & Chuyên ngành, Tư duy Giải quyết Vấn đề (Problem Solving)',
    description:
      'Điều phối kế hoạch cung ứng linh kiện sản xuất, theo dõi tiến độ xuất nhập khẩu, tối ưu tồn kho và làm việc với các đối tác vận chuyển quốc tế.',
    requirements:
      'Tốt nghiệp Đại học chuyên ngành Logistics, Kinh tế đối ngoại hoặc Kỹ thuật công nghiệp. Có 2 năm kinh nghiệm chuỗi cung ứng, sử dụng tốt Excel và tiếng Anh giao tiếp.',
    benefits:
      'Xe đưa đón từ Hà Nội - Bắc Ninh, phụ cấp ăn ca, thưởng sản xuất 2 kỳ/năm.',
    postedDate: '2026-11-18T08:00:00Z',
    originalUrl: 'https://careers.example.vn/jobs/sample-vn-009',
    sourceName: 'SAMPLE_SEED',
  },
  {
    externalId: 'SAMPLE-VN-010',
    title: 'Technical Project Manager / Scrum Master (SaaS Platform)',
    companyName: 'FPT Software Da Nang',
    industry: 'Công nghệ thông tin & Phần mềm',
    category: 'Product & Project Management',
    location: 'Ngũ Hành Sơn, Đà Nẵng',
    workMode: 'HYBRID',
    salary: '28 - 40 triệu VNĐ (GROSS)',
    experienceYears: 4,
    seniority: 'LEAD',
    educationLevel: 'BACHELOR',
    employmentType: 'FULL_TIME',
    skills: 'Project Management (Agile/Scrum), System Design, Tiếng Anh Giao tiếp & Chuyên ngành, Giao tiếp & Quản lý Các bên liên quan, Tư duy Giải quyết Vấn đề (Problem Solving)',
    description:
      'Quản lý toàn bộ vòng đời phát triển dự án phần mềm cho khách hàng Bắc Mỹ và Nhật Bản tại trung tâm công nghệ Đà Nẵng. Đảm bảo chất lượng chuyển giao, tiến độ Sprint và quản trị rủi ro dự án.',
    requirements:
      'Tối thiểu 4 năm kinh nghiệm trong ngành phần mềm, trong đó ít nhất 2 năm ở vị trí PM/Scrum Master. Tiếng Anh lưu loát, ưu tiên có chứng chỉ PMP hoặc PSM-I.',
    benefits:
      'Hỗ trợ tái định cư tại Đà Nẵng, gói chăm sóc sức khỏe FPT Care, thưởng dự án hàng quý.',
    postedDate: '2026-11-22T13:00:00Z',
    originalUrl: 'https://careers.example.vn/jobs/sample-vn-010',
    sourceName: 'SAMPLE_SEED',
  },
  {
    externalId: 'SAMPLE-VN-011',
    title: 'Senior DevOps & Cloud Infrastructure Engineer (AWS / Kubernetes)',
    companyName: 'Zalo Group',
    industry: 'Công nghệ thông tin & Phần mềm',
    category: 'Software Engineering',
    location: 'Làm việc từ xa (Remote)',
    workMode: 'REMOTE',
    salary: 'Thỏa thuận',
    experienceYears: 4,
    seniority: 'SENIOR',
    educationLevel: 'BACHELOR',
    employmentType: 'FULL_TIME',
    skills: 'AWS, Kubernetes, Docker, Linux, Python, System Design',
    description:
      'Thiết kế, tự động hóa CI/CD pipeline và vận hành hệ thống container orchestration quy mô lớn với yêu cầu uptime 99.99%.',
    requirements:
      'Có 4+ năm kinh nghiệm DevOps/SRE, làm chủ Kubernetes, Docker, AWS và Infrastructure-as-Code.',
    benefits:
      'Làm việc từ xa linh hoạt, thiết bị MacBook Pro M3 Max, thưởng hiệu năng hệ thống.',
    postedDate: '2026-11-25T06:00:00Z',
    originalUrl: 'https://careers.example.vn/jobs/sample-vn-011',
    sourceName: 'SAMPLE_SEED',
  },
  {
    externalId: 'SAMPLE-VN-012',
    title: 'Kế toán Tổng hợp (General Accountant - VAS/IFRS)',
    companyName: 'Masan Consumer Corporation',
    industry: 'Sản xuất, Chuỗi cung ứng & Logistics',
    category: 'Finance & Accounting',
    location: 'Dĩ An, Bình Dương',
    workMode: 'ONSITE',
    salary: '16 - 23 triệu VNĐ (GROSS)',
    experienceYears: 2,
    seniority: 'JUNIOR',
    educationLevel: 'BACHELOR',
    employmentType: 'FULL_TIME',
    skills: 'Kế toán VAS / IFRS, Advanced Excel, Tư duy Giải quyết Vấn đề (Problem Solving)',
    description:
      'Kiểm soát chứng từ kế toán nhà máy, lập báo cáo tài chính tháng/quý theo chuẩn mực VAS và phối hợp kiểm toán định kỳ.',
    requirements:
      'Tốt nghiệp chuyên ngành Kế toán - Kiểm toán, có từ 2 năm kinh nghiệm kế toán tổng hợp trong doanh nghiệp sản xuất.',
    benefits:
      'Lương tháng 13, thưởng KPI năm, xe đưa đón từ TP.HCM đi Bình Dương.',
    postedDate: '2026-11-20T10:00:00Z',
    originalUrl: 'https://careers.example.vn/jobs/sample-vn-012',
    sourceName: 'SAMPLE_SEED',
  },
];
