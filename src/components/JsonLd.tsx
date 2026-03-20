export default function JsonLd() {
  const organizationSchema = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'baisics',
    alternateName: [
      'baisics app',
      'baisics fitness',
      'baisics AI',
      'baisics AI fitness',
    ],
    url: 'https://www.baisics.app',
    logo: 'https://www.baisics.app/logo.png',
    description: 'AI-powered personalized fitness and nutrition planning. Personalized workout and nutrition plans in under 2 minutes.',
    contactPoint: {
      '@type': 'ContactPoint',
      email: 'john@baisics.app',
      contactType: 'customer service',
    },
    foundingDate: '2024',
  }

  const websiteSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'baisics',
    alternateName: 'baisics app',
    url: 'https://www.baisics.app',
    description: 'AI-powered personalized fitness and nutrition planning',
    publisher: {
      '@type': 'Organization',
      name: 'baisics',
      url: 'https://www.baisics.app',
    },
  }

  const appSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'baisics',
    alternateName: ['baisics app', 'baisics fitness'],
    applicationCategory: 'HealthApplication',
    operatingSystem: 'Web',
    url: 'https://www.baisics.app',
    description: 'Get your personalized workout and nutrition plan in 2 minutes. No cookie-cutter programs, no expensive trainers.',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
    provider: {
      '@type': 'Organization',
      name: 'baisics',
      url: 'https://www.baisics.app',
    },
  }

  const schemas = [organizationSchema, websiteSchema, appSchema]

  return (
    <>
      {schemas.map((schema, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
      ))}
    </>
  )
}
