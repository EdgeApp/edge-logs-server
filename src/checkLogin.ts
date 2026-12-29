import { asObject, asString } from 'cleaners'
import { DocumentScope } from 'nano'

import { isSafeCouchId } from './couchId'

const asLoginReq = asObject({
  _id: asString,
  authKey: asString
})

/**
 * Checks an untrusted username and password against the login database.
 * Throws if they are wrong.
 */
export async function checkLogin(
  logsLogin: DocumentScope<unknown>,
  loginUser: unknown,
  loginPassword: unknown
): Promise<void> {
  // Query strings can also produce arrays & objects, which this refuses:
  if (!isSafeCouchId(loginUser)) throw new Error('Invalid username')
  const loginDoc = await logsLogin.get(loginUser)
  const cleanLogin = asLoginReq(loginDoc)
  if (cleanLogin.authKey !== loginPassword) throw new Error('Wrong password')
}
