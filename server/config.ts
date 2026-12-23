import { config } from 'dotenv'
config({ quiet: true })

export const env = {
  get apiKey() {
    return process.env.DEEPSEEK_API_KEY || ''
  },
  get model() {
    return process.env.DEEPSEEK_MODEL || 'deepseek-flash'
  },
}
