import {requiresVerifiedInference} from '@/lib/platform/playground-privacy'
import {PageHeader} from '@/components/platform/page-header'
import {PlaygroundDeferredClient} from './playground-deferred-client'

export const dynamic = 'force-dynamic'

const playgroundShell = (
  <div className='mx-auto max-w-5xl space-y-10'>
    <PageHeader
      kicker='API Playground'
      title='Test Pryv bearer and MPP request shapes.'
      description='Build `/v1/*` or `/mpp/*` requests, choose `piiEntities`, and inspect the raw response or payment challenge.'
    />
  </div>
)

export default function PlaygroundPage() {
  if (requiresVerifiedInference()) {
    return (
      <PageHeader
        kicker='API Playground'
        title='Verified inference required'
        description='This playground cannot verify the enclave. Chat and preview requests are disabled.'
      />
    )
  }
  return <PlaygroundDeferredClient>{playgroundShell}</PlaygroundDeferredClient>
}
