// Fictional content for the judges' demo. Slugs match supabase/seed.sql.
export const categories = {
  finance: 'Finance', academics: 'Academics', hostel: 'Hostel & housing',
  wellbeing: 'Mental wellbeing', careers: 'Careers', it_admin: 'IT & administration',
} as const

export type Service = {
  slug: string
  category: keyof typeof categories
  name: string
  summary: string
  department: string | null
  eligibility: string
  preparation: string[]
  guidance: string
}

export const services: Service[] = [
  {
    slug: 'financial-assistance', category: 'finance', name: 'Financial assistance',
    summary: 'Get guidance on fee payments and payment difficulties.', department: 'Finance Office',
    eligibility: 'Demo students only. A request does not approve a fee extension.',
    preparation: ['Choose the fee or payment question you need help with.', 'Use a fictional amount and due date for this demonstration.'],
    guidance: 'Describe your payment question briefly. The Finance Office would review the request and explain the available options. No extension, scholarship or refund is guaranteed. Do not include bank details or payment card numbers.',
  },
  {
    slug: 'academic-support', category: 'academics', name: 'Academic support',
    summary: 'Find help with attendance questions and leave procedures.', department: 'Academic Office',
    eligibility: 'Demo students only. Staff must review any application separately.',
    preparation: ['Choose an attendance or leave question.', 'Use a fictional course and dates. No medical documents are needed for this demo.'],
    guidance: 'Explain which attendance or leave procedure you need help with. The Academic Office would guide you through the next steps. This demonstration cannot approve leave or change attendance records. Do not include diagnoses or medical records.',
  },
  {
    slug: 'hostel-support', category: 'hostel', name: 'Hostel and housing',
    summary: 'Ask about routine maintenance or the room-change process.', department: 'Hostel Office',
    eligibility: 'Demo residents only. A request does not approve a room change.',
    preparation: ['Choose routine maintenance or a room-change question.', 'Use a fictional building and room number.'],
    guidance: 'Describe the routine maintenance issue or ask about the room-change process. The Hostel Office would review the request. No repair appointment or room allocation is confirmed here. This demo is not monitored for emergencies.',
  },
  {
    slug: 'mental-wellbeing', category: 'wellbeing', name: 'Mental wellbeing',
    summary: 'Counselling information will appear here when the service is connected.', department: null,
    eligibility: 'No sensitive enquiries or appointments are accepted in this demo.', preparation: [],
    guidance: 'This is a directory preview. Counselling, appointments and urgent support are not connected.',
  },
  {
    slug: 'career-support', category: 'careers', name: 'Career support',
    summary: 'Placement and career guidance will be added in a later stage.', department: null,
    eligibility: 'This service is not accepting requests.', preparation: [],
    guidance: 'This is a directory preview. Placement advice, appointments and job applications are not available yet.',
  },
  {
    slug: 'it-administration', category: 'it_admin', name: 'IT and administration',
    summary: 'Campus account and administration support will be added later.', department: null,
    eligibility: 'This service is not accepting requests.', preparation: [],
    guidance: 'This is a directory preview. Account recovery and administration workflows are not connected. Never share a password here.',
  },
]

export const resources = services.filter(service => service.department).map(service => ({
  slug: service.slug,
  category: service.category,
  title: `${service.name}: getting started`,
  text: `${service.guidance}\n\nBefore you begin:\n${service.preparation.map(item => `• ${item}`).join('\n')}\n\n${service.eligibility}`,
}))
