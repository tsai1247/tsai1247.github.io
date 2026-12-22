import type { TreeNode } from '@/common/graph'
import { pending } from '@/common/graph'
import { buildSky } from '@/common/sky'

/**
 * Content for the home page star chart. Every node can have `children`, to any depth.
 * Fields: label, sub (second line), detail (shown in its dialog), icon (mdi-*), link ('/path' in-site, else new tab).
 * Layout is automatic: each top-level branch becomes a real constellation, picked by size.
 * `pending()` marks content not written yet; it renders as "觀測研究中".
 */
export const profileTree: TreeNode = {
  label: 'tsai1247',
  background: 'avatar',
  children: [
    {
      label: '關於我',
      icon: 'mdi-account-outline',
      children: [
        {
          label: '蔡文龍 Wen-Lung Tsai',
          sub: '軟體工程師 · LLM 推論加速',
          detail: '2 年以上經驗，近期專注於 vLLM 上的投機解碼、自動調參與效能分析；兩項技術已申請專利',
        },
        {
          label: '陽明交大 資工所 碩士',
          sub: '2022 – 2024',
          detail: '論文：A Formal Termination Proof for Reversible Abstract Machines（Agda）',
        },
        {
          label: '中央大學 資工系 學士',
          sub: '2018 – 2022',
          detail: 'ICPC 台北站銅牌（2019–2021 連續三年）· CPE 前 1.5%',
        },
      ],
    },
    {
      label: '經歷',
      icon: 'mdi-briefcase-outline',
      children: [
        {
          label: '智邦科技 UnieAI',
          sub: 'AI 基礎架構工程師 · 2025 – 2026',
          detail: 'Python · vLLM · SGLang',
          children: [
            { label: 'DSC 動態策略控制', detail: '在 vLLM 中依負載自動切換投機解碼並優化排程，解決高併發下延遲驟升；已申請專利' },
            { label: 'NPU 投機解碼移植', detail: '移植至 vLLM 的 NPU 後端，首字延遲降低 30%（1.4 倍）；已申請專利' },
            { label: 'UnieConfig 自動調參', detail: '自動搜尋 batch size、GPU 記憶體使用率與 tensor parallel，整合為 vLLM 內建入口' },
            { label: 'LLM 效能測試平台', detail: 'Web UI／CLI、批次執行、即時 Log、Nsight Systems profiling，並以 LLM 產生瓶頸報告' },
            { label: '產品打包流程', detail: '一鍵建置與程式碼混淆、License 與主程式分離，支援版本 vLLM 0.11 → 0.18' },
          ],
        },
        {
          label: '新代科技',
          sub: '軟體工程師 · 2023 – 2025',
          detail: 'Vue.js · C#/.NET · PostgreSQL',
          children: [
            { label: '工廠即時監控雲平台', detail: '前端儀表板、後端 API 與控制器資料收集，即時掌握機台產量、加工狀態、警報與出勤' },
            { label: '700 台機台客戶專案', detail: '開發控制器端操作紀錄功能並重構既有程式碼' },
          ],
        },
      ],
    },
    {
      label: '技能',
      icon: 'mdi-tools',
      children: [
        { label: 'LLM 推論', sub: 'vLLM · SGLang · 投機解碼 · NPU 移植' },
        { label: 'GPU 與工具', sub: 'NVIDIA A100／B300 · Nsight Systems · Docker' },
        { label: '程式語言', sub: 'Python · C# · TypeScript · SQL · C/C++' },
        { label: 'Web', sub: 'FastAPI · .NET · PostgreSQL · React · Vue.js' },
        { label: '語言', sub: '中文（母語）· 英文（CEFR B1–B2）' },
      ],
    },
    {
      label: '作品',
      icon: 'mdi-folder-star-outline',
      children: [
        {
          label: 'LunarFan 後援會平台',
          sub: 'React · Hono · Supabase · Flutter',
          detail: '網頁、iOS／Android App 與管理後台；籌備上線中',
          link: 'https://lunar.fan',
        },
        {
          label: 'gloss 查詞工具',
          sub: 'FastAPI · PostgreSQL · React',
          detail: '以 LLM 解釋日文／英文詞彙：形態素分析加 LLM 校正斷詞，兩層快取避免重複呼叫',
        },
        {
          label: '這座星圖',
          sub: 'Vue 3 · Canvas',
          detail: '依現在時間與地點即時計算的真實星空',
          link: 'https://github.com/tsai1247/tsai1247.github.io',
        },
      ],
    },
    {
      label: '聯絡',
      icon: 'mdi-message-outline',
      children: [
        { label: 'LinkedIn', icon: 'mdi-linkedin', link: 'https://www.linkedin.com/in/wen-lung-tsai-357330209' },
        { label: 'GitHub', icon: 'mdi-github', link: 'https://github.com/tsai1247' },
        // When ready: { label: 'Email', icon: 'mdi-email-outline', link: 'mailto:...' }
        { ...pending('Email'), icon: 'mdi-email-outline' },
      ],
    },
  ],
}

export const profileGraph = () => buildSky(profileTree)
