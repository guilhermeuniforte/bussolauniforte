import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// Limpa o que cada teste desenhou na tela antes do próximo.
afterEach(() => cleanup())
