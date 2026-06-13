// T3X Capability Keywords for GeBIZ Tender Matching

const T3X_KEYWORDS = {

  // Software Development
  software: [
    'software development', 'web development', 'web application',
    'mobile application', 'app development', 'portal development',
    'system development', 'custom development', 'full stack',
    'frontend', 'backend', 'API development', 'microservices'
  ],

  // AI & Machine Learning
  ai: [
    'artificial intelligence', 'machine learning', 'deep learning',
    'AI solution', 'chatbot', 'virtual assistant', 'NLP',
    'natural language processing', 'computer vision', 'predictive analytics',
    'generative AI', 'large language model', 'LLM', 'GenAI'
  ],

  // Automation & RPA
  automation: [
    'robotic process automation', 'RPA', 'workflow automation',
    'process automation', 'intelligent automation', 'digital transformation',
    'automation solution', 'bot development'
  ],

  // IT Services
  it: [
    'IT consultancy', 'IT services', 'IT solution', 'cloud migration',
    'cloud computing', 'AWS', 'Azure', 'system integration',
    'IT infrastructure', 'managed services', 'IT support'
  ],

  // IoT
  iot: [
    'Internet of Things', 'IoT', 'sensor', 'smart building',
    'smart facility', 'remote monitoring', 'connected devices'
  ],

  // Data
  data: [
    'data analytics', 'data engineering', 'data pipeline',
    'business intelligence', 'dashboard', 'data visualisation',
    'data visualization', 'reporting system', 'data management'
  ]

};

// Minimum score to trigger alert (out of 10)
const MATCH_THRESHOLD = 4;

export { T3X_KEYWORDS, MATCH_THRESHOLD };
