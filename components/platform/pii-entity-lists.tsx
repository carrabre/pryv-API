import {additionalPiiEntities, defaultPiiEntities} from '@/lib/platform/pii-entities'

const lists = [
  {
    label: `${defaultPiiEntities.length} default types`,
    detail: 'Redacted when you do not send piiEntities, or send an empty list.',
    items: defaultPiiEntities,
  },
  {
    label: `${additionalPiiEntities.length} more types`,
    detail:
      'Redacted only when you name them. Your list replaces the default one, so send all default types plus the ones you add.',
    items: additionalPiiEntities,
  },
]

export function PiiEntityLists() {
  return (
    <>
      <div className='mt-6 grid gap-4 xl:grid-cols-2'>
        {lists.map((list) => (
          <div key={list.label} className='doc-loose-note'>
            <p className='d-eyebrow'>{list.label}</p>
            <p className='mt-2 text-xs text-muted-foreground'>{list.detail}</p>
            <p className='doc-code-list'>{list.items.join(', ')}</p>
          </div>
        ))}
      </div>
      <p className='mt-4 text-sm text-muted-foreground'>
        SECRET covers API keys, access tokens, private keys, and passwords next to a label or in a
        URL. NATIONAL_ID covers ID, tax and insurance numbers of many countries and labelled record
        numbers. A name that is on neither list returns 400 UNSUPPORTED_PII_ENTITY.
      </p>
    </>
  )
}
