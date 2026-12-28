'use client'

import { User } from '@/models/auth'
import { createContext, useContext, useEffect, useState } from 'react'
import { getCurrentUser, TOKEN_KEY } from '@/networking/server_requests'
import { usePathname, useRouter } from 'next/navigation'
import { useCurrentProject } from '../navigation/ProjectSelector'

const AuthContext = createContext<User | null>(null)

const LOGIN_PAGE = '/login'
// Pages a logged-in user can visit before choosing a project
const NO_PROJECT_PAGES = ['/choose-project', '/create-project']

/**
 * Checks the login on every navigation and redirects to /login or
 * /choose-project as needed. Pages render only once their requirements are
 * met, so they never fetch with a missing or expired login.
 */
export function Auth(props: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const project = useCurrentProject()

  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    async function checkLogin() {
      if (!localStorage.getItem(TOKEN_KEY)) {
        if (pathname !== LOGIN_PAGE) router.push(LOGIN_PAGE)
        return
      }
      const response = await getCurrentUser()
      if (!response.ok) {
        // Expired or invalid login
        localStorage.removeItem(TOKEN_KEY)
        setUser(null)
        if (pathname !== LOGIN_PAGE) router.push(LOGIN_PAGE)
        return
      }
      setUser(await response.json())
    }
    checkLogin()
  }, [router, pathname])

  const needsProject = !NO_PROJECT_PAGES.includes(pathname)

  useEffect(() => {
    if (user && !project && needsProject) {
      router.push('/choose-project')
    }
  }, [user, project, needsProject, router])

  const canRender =
    pathname === LOGIN_PAGE ||
    (user !== null && (project !== null || !needsProject))

  return (
    <AuthContext.Provider value={user}>
      {canRender ? (
        props.children
      ) : (
        <div className='flex h-full justify-center items-center'>
          <span className='loading loading-dots loading-lg'></span>
        </div>
      )}
    </AuthContext.Provider>
  )
}

export const useAuth = (): User | null => {
  return useContext(AuthContext)
}
