export type SkillGroup = {
  category: string
  skills: string[]
}

export const skillGroups: SkillGroup[] = [
  {
    category: 'Home & property',
    skills: ['Carpenter', 'Plumber', 'Electrician', 'Painter', 'Mason', 'Roofer', 'Tiler', 'Locksmith', 'Glazier', 'Cleaner', 'Gardener', 'Pest control specialist', 'Home inspector', 'Interior designer'],
  },
  {
    category: 'Traditional crafts',
    skills: ['Potter', 'Blacksmith', 'Handloom weaver', 'Embroiderer', 'Tailor', 'Leatherworker', 'Woodcarver', 'Bamboo artisan', 'Basket maker', 'Stone carver', 'Jewellery maker', 'Instrument maker', 'Antique restorer', 'Traditional toy maker'],
  },
  {
    category: 'Electrical & appliances',
    skills: ['Appliance repairer', 'Refrigeration technician', 'Solar installer', 'CCTV installer', 'Lift technician', 'Generator mechanic', 'Welding specialist', 'Electronics repairer', 'Water purifier technician', 'Home automation installer'],
  },
  {
    category: 'Automotive & mobility',
    skills: ['Car mechanic', 'Motorcycle mechanic', 'Bicycle mechanic', 'Electric vehicle technician', 'Auto electrician', 'Tyre technician', 'Vehicle detailer', 'Auto body repairer', 'Marine mechanic', 'Roadside assistance provider'],
  },
  {
    category: 'Technology & devices',
    skills: ['Mobile phone repairer', 'Computer repair technician', 'Network technician', 'Printer technician', 'Web developer', 'Mobile app developer', 'UX designer', 'IT support specialist', 'Data analyst', 'Cybersecurity technician'],
  },
  {
    category: 'Creative & media',
    skills: ['Photographer', 'Videographer', 'Video editor', 'Graphic designer', 'Illustrator', 'Animator', 'Sign painter', 'Voice artist', 'Musician', 'Sound engineer', 'Copywriter', 'Translator'],
  },
  {
    category: 'Food & hospitality',
    skills: ['Chef', 'Home cook', 'Baker', 'Cake decorator', 'Caterer', 'Barista', 'Food photographer', 'Meal-prep provider', 'Restaurant server', 'Hospitality coordinator'],
  },
  {
    category: 'Beauty & personal care',
    skills: ['Hair stylist', 'Barber', 'Makeup artist', 'Nail technician', 'Beauty therapist', 'Henna artist', 'Wardrobe stylist', 'Personal shopper', 'Pet groomer'],
  },
  {
    category: 'Learning & coaching',
    skills: ['Math tutor', 'Science tutor', 'Language tutor', 'Music teacher', 'Dance instructor', 'Art teacher', 'Computer tutor', 'Career coach', 'Fitness coach', 'Yoga instructor'],
  },
  {
    category: 'Events & entertainment',
    skills: ['Event planner', 'Wedding decorator', 'Florist', 'DJ', 'Emcee', 'Stage technician', 'Lighting technician', 'Magician', 'Dance performer', 'Party equipment provider'],
  },
  {
    category: 'Agriculture & outdoors',
    skills: ['Farmer', 'Irrigation technician', 'Landscaper', 'Arborist', 'Plant nursery worker', 'Livestock caretaker', 'Beekeeper', 'Aquaculture worker', 'Well driller', 'Farm equipment mechanic'],
  },
  {
    category: 'Business & professional',
    skills: ['Accountant', 'Bookkeeper', 'Tax preparer', 'Business consultant', 'Marketing specialist', 'Research assistant', 'Resume writer', 'Virtual assistant', 'Project coordinator'],
  },
  {
    category: 'Transport & logistics',
    skills: ['Delivery rider', 'Courier', 'Moving helper', 'Professional driver', 'Tour guide', 'Packing specialist', 'Warehouse assistant', 'Vehicle recovery operator'],
  },
  {
    category: 'Specialist & community',
    skills: ['Accessibility consultant', 'Repair cafe facilitator', 'Sewing machine technician', 'Waterproofing specialist', 'Safety equipment inspector', 'Waste sorting educator', 'Community interpreter', 'Traditional instrument tuner', 'Custom furniture maker'],
  },
]

export const skillCount = skillGroups.reduce((total, group) => total + group.skills.length, 0)
