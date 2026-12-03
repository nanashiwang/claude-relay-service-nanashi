const {
  DEFAULT_CODEX_CLIENT_VERSION,
  DEFAULT_CODEX_ORIGINATOR,
  DEFAULT_CODEX_USER_AGENT,
  normalizeChatGPTCodexModel,
  resolveCodexClientVersion,
  buildChatGPTCodexClientHeaders
} = require('../src/utils/openaiCodexRequest')
const { shouldPassThroughCodexRequest } = require('../src/utils/codexAutoReview')

const desktopUserAgent =
  'Codex Desktop/0.166.0-alpha.5.1 (Windows 10.0.19045; x86_64) unknown (Codex Desktop; 26.1027.51404)'

describe('openaiCodexRequest helpers', () => {
  describe('normalizeChatGPTCodexModel', () => {
    it('maps the common gpt-5.6 Terra typo to the upstream slug', () => {
      expect(normalizeChatGPTCodexModel('gpt-5.6-tarre')).toBe('gpt-5.6-terra')
      expect(normalizeChatGPTCodexModel(' GPT-5.6-TARRE ')).toBe('gpt-5.6-terra')
    })

    it('keeps canonical and non-string models intact', () => {
      expect(normalizeChatGPTCodexModel(' gpt-5.6-luna ')).toBe('gpt-5.6-luna')
      expect(normalizeChatGPTCodexModel(null)).toBeNull()
    })
  })

  describe('resolveCodexClientVersion', () => {
    it('defaults missing or invalid versions', () => {
      expect(resolveCodexClientVersion('', 'gpt-5.6-luna')).toBe(DEFAULT_CODEX_CLIENT_VERSION)
      expect(resolveCodexClientVersion('invalid', 'gpt-5.6-luna')).toBe(
        DEFAULT_CODEX_CLIENT_VERSION
      )
    })

    it('upgrades old client versions for gpt-5.6 models', () => {
      expect(resolveCodexClientVersion('0.118.0', 'gpt-5.6-luna')).toBe(
        DEFAULT_CODEX_CLIENT_VERSION
      )
    })

    it('preserves modern versions', () => {
      expect(resolveCodexClientVersion('0.144.1', 'gpt-5.6-luna')).toBe('0.144.1')
      expect(resolveCodexClientVersion('0.145.0', 'gpt-5.6-luna')).toBe('0.145.0')
    })
  })

  describe('buildChatGPTCodexClientHeaders', () => {
    it('routes Codex TUI natively and forwards the version from its User-Agent', () => {
      const userAgent =
        'codex-tui/0.173.0 (Mac OS 26.5.2; arm64) iTerm.app/3.6.11 (codex-tui; 0.173.0)'
      const headers = { 'user-agent': userAgent, originator: 'codex-tui' }
      expect(shouldPassThroughCodexRequest({ headers }, 'gpt-6.2-astra')).toBe(true)
      expect(buildChatGPTCodexClientHeaders(headers, 'gpt-6.2-astra')).toEqual({
        ...headers,
        version: '0.173.0'
      })
    })

    it.each(['gpt-6.1-sol', 'gpt-6-sol'])('preserves Desktop requests for %s', (model) => {
      const headers = { 'user-agent': desktopUserAgent, originator: 'Codex Desktop' }
      expect(shouldPassThroughCodexRequest({ headers }, model)).toBe(true)
      expect(buildChatGPTCodexClientHeaders(headers, model)).toEqual({
        ...headers,
        version: '0.166.0-alpha.5.1'
      })
    })

    it('prefers an explicit valid version and falls back to the Desktop version if invalid', () => {
      const headers = { 'user-agent': desktopUserAgent }
      expect(buildChatGPTCodexClientHeaders({ ...headers, version: '0.165.0' }).version).toBe(
        '0.165.0'
      )
      expect(buildChatGPTCodexClientHeaders({ ...headers, version: 'unknown' })).toEqual({
        ...headers,
        version: '0.166.0-alpha.5.1'
      })
    })

    it.each(['codex_exec', 'codex_cli_rs', 'codex_vscode'])(
      'preserves the reported version of %s when the version header is missing',
      (client) => {
        const headers = { 'user-agent': `${client}/0.118.0` }
        expect(shouldPassThroughCodexRequest({ headers }, 'gpt-5.6-sol')).toBe(true)
        expect(buildChatGPTCodexClientHeaders(headers, 'gpt-5.6-sol')).toEqual({
          ...headers,
          version: '0.118.0'
        })
      }
    )

    it.each([
      'Codex Desktop/no-version',
      'codex-tui/unknown',
      'Other/1.0 Codex Desktop/2.0',
      'Codex Desktop/1.2\r\nX: y'
    ])('does not select the native Codex path for a malformed identity', (userAgent) => {
      expect(
        shouldPassThroughCodexRequest({ headers: { 'user-agent': userAgent } }, 'gpt-6-sol')
      ).toBe(false)
    })

    it('adds Codex client identity headers by default', () => {
      expect(buildChatGPTCodexClientHeaders({}, 'gpt-5.6-luna')).toEqual({
        version: DEFAULT_CODEX_CLIENT_VERSION,
        originator: DEFAULT_CODEX_ORIGINATOR,
        'user-agent': DEFAULT_CODEX_USER_AGENT
      })
    })

    it('preserves valid incoming Codex identity headers', () => {
      expect(
        buildChatGPTCodexClientHeaders(
          {
            version: '0.145.0',
            originator: 'codex_vscode',
            'user-agent': 'codex_vscode/1.2.3'
          },
          'gpt-5.6-luna'
        )
      ).toEqual({
        version: '0.145.0',
        originator: 'codex_vscode',
        'user-agent': 'codex_vscode/1.2.3'
      })
    })

    it('replaces invalid originator and non-Codex user-agent', () => {
      expect(
        buildChatGPTCodexClientHeaders(
          {
            originator: 'Codex Desktop',
            'user-agent': 'Mozilla/5.0'
          },
          'gpt-5.6-luna'
        )
      ).toEqual({
        version: DEFAULT_CODEX_CLIENT_VERSION,
        originator: DEFAULT_CODEX_ORIGINATOR,
        'user-agent': DEFAULT_CODEX_USER_AGENT
      })
    })
  })
})
