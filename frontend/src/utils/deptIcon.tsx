import {
  Accessibility,
  Award,
  Briefcase,
  Building2,
  Bus,
  FileText,
  Globe,
  GraduationCap,
  Headset,
  HeartHandshake,
  Landmark,
  Shield,
} from 'lucide-react'

export function getDeptIcon(id: string, size = 25) {
  const props = { size, strokeWidth: 1.9 }
  switch (id) {
    case 'counseling_crisis':
      return <HeartHandshake {...props} />
    case 'campus_safety':
      return <Shield {...props} />
    case 'it_helpdesk':
      return <Headset {...props} />
    case 'financial_aid':
      return <Award {...props} />
    case 'bursar_billing':
      return <Landmark {...props} />
    case 'registrar':
      return <FileText {...props} />
    case 'academic_advising':
      return <GraduationCap {...props} />
    case 'housing_dining':
      return <Building2 {...props} />
    case 'transport_office':
      return <Bus {...props} />
    case 'placement_cell':
      return <Briefcase {...props} />
    case 'international_office':
      return <Globe {...props} />
    case 'accessibility_services':
      return <Accessibility {...props} />
    default:
      return <Headset {...props} />
  }
}
