import { expect } from 'chai'
import { createServer, Server } from 'http'
import { afterEach, beforeEach, describe, it } from 'mocha'
import nano, { DocumentScope } from 'nano'
import { AddressInfo } from 'net'

import { checkLogin } from '../src/checkLogin'

describe('checkLogin', function () {
  let couch: Server
  let couchRequests: string[]
  let logsLogin: DocumentScope<unknown>

  // Talks to a stand-in CouchDB through the real nano,
  // so these tests see the exact paths it would send:
  beforeEach(async function () {
    couchRequests = []
    couch = createServer((req, res) => {
      couchRequests.push(`${req.method ?? ''} ${req.url ?? ''}`)
      res.setHeader('content-type', 'application/json')
      // Before Node 19, `close` waits for idle connections:
      res.setHeader('connection', 'close')
      if (req.url === '/logs_login/operator') {
        res.end(JSON.stringify({ _id: 'operator', authKey: 'hunter2' }))
      } else {
        res.statusCode = 404
        res.end(JSON.stringify({ error: 'not_found', reason: 'missing' }))
      }
    })
    await new Promise<void>(resolve => couch.listen(0, '127.0.0.1', resolve))
    const { port } = couch.address() as AddressInfo
    logsLogin = nano(`http://127.0.0.1:${port}`).use('logs_login')
  })

  afterEach(async function () {
    await new Promise(resolve => couch.close(resolve))
  })

  async function getError(user: unknown, password: unknown): Promise<string> {
    return await checkLogin(logsLogin, user, password).then(
      () => 'none',
      (error: unknown) => String(error)
    )
  }

  it('accepts a correct login', async function () {
    expect(await getError('operator', 'hunter2')).equals('none')
  })

  it('rejects a wrong password or unknown user', async function () {
    expect(await getError('operator', 'nope')).equals('Error: Wrong password')
    expect(await getError('operator', undefined)).equals(
      'Error: Wrong password'
    )
    expect(await getError('nobody', 'hunter2')).not.equals('none')
  })

  it('refuses special ids without asking CouchDB', async function () {
    for (const user of [
      '_local/../../_all_dbs',
      '_local/../../logs_records/_all_docs?limit=1000&include_docs=true',
      'x_local/../../_node/_local/_config',
      '_design/../../logs_records/some-log',
      '_all_docs',
      '..',
      '.',
      '',
      undefined,
      ['_local/../../_all_dbs'],
      { a: '_local/../../_all_dbs' }
    ]) {
      expect(await getError(user, 'x'), String(user)).equals(
        'Error: Invalid username'
      )
    }
    expect(couchRequests).deep.equals([])
  })
})
