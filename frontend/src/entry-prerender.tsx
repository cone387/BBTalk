import { renderToStaticMarkup } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom/server'
import ComparePage from './pages/ComparePage'
import DeployGuidePage from './pages/DeployGuidePage'
import EnglishLandingPage from './pages/EnglishLandingPage'
import LandingPage from './pages/LandingPage'
import { ThemeProvider } from './theme/ThemeContext'

export type PrerenderPageKey = 'landing' | 'deploy' | 'compare' | 'en'

function renderPageComponent(page: PrerenderPageKey) {
  switch (page) {
    case 'deploy':
      return <DeployGuidePage />
    case 'compare':
      return <ComparePage />
    case 'en':
      return <EnglishLandingPage />
    case 'landing':
    default:
      return <LandingPage />
  }
}

export function renderPageMarkup(page: PrerenderPageKey, location: string): string {
  return renderToStaticMarkup(
    <ThemeProvider>
      <StaticRouter location={location}>
        {renderPageComponent(page)}
      </StaticRouter>
    </ThemeProvider>,
  )
}

export function renderLandingMarkup(location = '/about'): string {
  return renderPageMarkup('landing', location)
}
