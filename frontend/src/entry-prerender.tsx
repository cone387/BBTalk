import { renderToStaticMarkup } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom/server'
import LandingPage from './pages/LandingPage'
import { ThemeProvider } from './theme/ThemeContext'

export function renderLandingMarkup(location = '/about'): string {
  return renderToStaticMarkup(
    <ThemeProvider>
      <StaticRouter location={location}>
        <LandingPage />
      </StaticRouter>
    </ThemeProvider>,
  )
}
