import { Issuer } from 'openid-client'
import type { BaseClient } from 'openid-client'
import { config } from '../config/index.js'

let _clientPromise: Promise<BaseClient> | null = null

export function getKeycloakClient(): Promise<BaseClient> {
    if (!_clientPromise) {
        _clientPromise = (async () => {
            const issuer = await Issuer.discover(
                `${config.keycloak.url}/realms/${config.keycloak.realm}`
            )
            return new issuer.Client({
                client_id:     config.keycloak.clientId,
                client_secret: config.keycloak.clientSecret,
                redirect_uris: [`${config.app.backendUrl}/auth/callback`],
                response_types: ['code']
            })
        })()
        _clientPromise.catch(() => { _clientPromise = null })
    }
    return _clientPromise!
}
