export type User = {
  name: string
  username: string
}

export type CreateUserRequest = {
  name: string
  username: string
  password: string
}

export type CreateProjectRequest = {
  name: string
  ebird_username: string
  ebird_password: string
}

export type Project = {
  id: number
  name: string
  ebird_username: string
}

export type UpdateProjectRequest = {
  name: string
  ebird_username: string
  // Empty keeps the stored password
  ebird_password: string
}
