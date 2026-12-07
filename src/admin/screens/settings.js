/**
 * Settings: safety switches, connection details and health checks.
 */
import { Button, Icon, Notice, ToggleControl } from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { caution, check as checkIcon, info, update } from '@wordpress/icons';

import { api } from '../api';
import { CopyField, ScreenHeader, Skeleton } from '../components';

const settings = window.viagentSettings;

const STATUS_ICONS = {
	good: checkIcon,
	info,
	warning: caution,
	critical: caution,
};

const STATUS_LABELS = {
	good: __( 'OK', 'viagent' ),
	info: __( 'Note', 'viagent' ),
	warning: __( 'Check', 'viagent' ),
	critical: __( 'Problem', 'viagent' ),
};

/**
 * Checks that need a real HTTP request, run from the browser: an AI app calls
 * the same URL, and WordPress loopback requests hang on single-threaded servers.
 *
 * @return {Promise<Object[]>} Check results.
 */
async function browserChecks() {
	const results = [];
	const request = ( url, options ) =>
		window.fetch( url, { credentials: 'omit', ...options } );

	try {
		const response = await request( settings.endpoint, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: '{"jsonrpc":"2.0","id":1,"method":"ping"}',
		} );
		const ok = [ 401, 503 ].includes( response.status );
		results.push( {
			id: 'endpoint',
			status: ok ? 'good' : 'critical',
			label: __( 'Connection URL', 'viagent' ),
			message: ok
				? __(
						'The connection URL is online and requires a key.',
						'viagent'
					)
				: sprintf(
						/* translators: %d: HTTP status code */
						__(
							'The connection URL answered with an unexpected status (%d).',
							'viagent'
						),
						response.status
					),
			fix: ok
				? ''
				: __(
						'A security plugin, firewall or cache may be blocking /wp-json/. Allow requests to /wp-json/viagent/.',
						'viagent'
					),
		} );
	} catch {
		results.push( {
			id: 'endpoint',
			status: 'critical',
			label: __( 'Connection URL', 'viagent' ),
			message: __(
				'The connection URL could not be reached.',
				'viagent'
			),
			fix: __(
				'Check that the REST API is not disabled by a security plugin or firewall.',
				'viagent'
			),
		} );
		return results;
	}

	try {
		const response = await request( settings.probeUrl, {
			headers: { Authorization: 'Bearer viagent-probe' },
		} );
		const body = await response.json();
		results.push(
			body.authorization
				? {
						id: 'auth_header',
						status: 'good',
						label: __( 'Key header', 'viagent' ),
						message: __(
							'Your server passes the key header through to WordPress.',
							'viagent'
						),
					}
				: {
						id: 'auth_header',
						status: 'warning',
						label: __( 'Key header', 'viagent' ),
						message: __(
							'Your server removes the "Authorization" header, so apps sending the key that way are rejected. Apps can send it as "X-VIAGENT-Key" instead.',
							'viagent'
						),
						fix: __(
							'Add this line to .htaccess above "# BEGIN WordPress": SetEnvIf Authorization "(.*)" HTTP_AUTHORIZATION=$1',
							'viagent'
						),
					}
		);
	} catch {
		// Reachability is already reported above.
	}

	return results;
}

/**
 * A settings section: what it is on the left, its controls on the right.
 *
 * @param {Object}  props
 * @param {string}  props.title       Title.
 * @param {string}  props.description Description.
 * @param {Element} props.action      Optional button below the description.
 * @param {Element} props.children    Controls.
 */
function Group( { title, description, action, children } ) {
	return (
		<section className="viagent-setting">
			<div className="viagent-setting__about">
				<h3>{ title }</h3>
				<p className="viagent-muted">{ description }</p>
				{ action }
			</div>
			<div className="viagent-panel viagent-setting__body">
				{ children }
			</div>
		</section>
	);
}

function HealthChecks() {
	const [ checks, setChecks ] = useState( null );
	const [ error, setError ] = useState( null );

	const run = () => {
		setChecks( null );
		setError( null );
		Promise.all( [ api.getHealth(), browserChecks() ] )
			.then( ( [ server, browser ] ) => {
				const [ first, ...rest ] = server.checks;
				// Keep the pause warning first, then permalinks, then reachability.
				setChecks(
					first?.id === 'paused'
						? [ first, ...browser, ...rest ]
						: [ ...browser, ...server.checks ]
				);
			} )
			.catch( ( e ) => setError( e.message ) );
	};

	useEffect( run, [] );

	return (
		<Group
			title={ __( 'Connection check', 'viagent' ) }
			description={ __(
				'Looks for hosting problems that stop AI apps from connecting.',
				'viagent'
			) }
			action={
				<Button
					variant="secondary"
					size="compact"
					icon={ update }
					onClick={ run }
					disabled={ ! checks && ! error }
					accessibleWhenDisabled
				>
					{ __( 'Run again', 'viagent' ) }
				</Button>
			}
		>
			{ error && (
				<Notice status="error" isDismissible={ false }>
					{ error }
				</Notice>
			) }
			{ ! checks && ! error && <Skeleton rows={ 5 } /> }
			{ checks && (
				<ul className="viagent-health">
					{ checks.map( ( check ) => (
						<li
							key={ check.id }
							className={ `is-${ check.status }` }
						>
							<Icon
								icon={ STATUS_ICONS[ check.status ] }
								size={ 24 }
							/>
							<div>
								<strong>
									<span className="screen-reader-text">
										{ STATUS_LABELS[ check.status ] }
										:{ ' ' }
									</span>
									{ check.label }
								</strong>
								<p>{ check.message }</p>
								{ check.fix && (
									<p>
										<strong>
											{ __( 'How to fix:', 'viagent' ) }
										</strong>{ ' ' }
										{ check.fix }
									</p>
								) }
							</div>
						</li>
					) ) }
				</ul>
			) }
		</Group>
	);
}

export default function Settings( { state, onStateChange, onTogglePaused } ) {
	const [ error, setError ] = useState( null );

	const save = async ( data ) => {
		try {
			onStateChange( await api.updateSettings( data ) );
		} catch ( e ) {
			setError( e.message );
		}
	};

	return (
		<>
			<ScreenHeader
				title={ __( 'Settings', 'viagent' ) }
				description={ __(
					'These apply to every connected AI app.',
					'viagent'
				) }
			/>

			{ error && (
				<Notice status="error" onRemove={ () => setError( null ) }>
					{ error }
				</Notice>
			) }

			<Group
				title={ __( 'Safety', 'viagent' ) }
				description={ __(
					'Stop all AI access, or decide whether deleted content can be recovered.',
					'viagent'
				) }
			>
				<div className="viagent-option">
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'Pause all AI access', 'viagent' ) }
						help={ __(
							'Instantly blocks every connected app. Connections are kept, so you can resume any time.',
							'viagent'
						) }
						checked={ Boolean( state?.paused ) }
						disabled={ ! state }
						onChange={ onTogglePaused }
					/>
				</div>
				<div
					className={ `viagent-option ${
						state?.allow_permanent_delete ? 'is-danger' : ''
					}` }
				>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'Allow permanent deletion', 'viagent' ) }
						help={
							state?.allow_permanent_delete
								? __(
										'On: AI apps with delete access can skip the trash and delete media. This can’t be undone.',
										'viagent'
									)
								: __(
										'Off (recommended): deleted posts go to the trash, and media can’t be deleted.',
										'viagent'
									)
						}
						checked={ Boolean( state?.allow_permanent_delete ) }
						disabled={ ! state }
						onChange={ ( value ) =>
							save( { allow_permanent_delete: value } )
						}
					/>
				</div>
			</Group>

			<HealthChecks />

			<Group
				title={ __( 'Connection details', 'viagent' ) }
				description={ __(
					'For setting up an app by hand.',
					'viagent'
				) }
			>
				<div className="viagent-option">
					<CopyField
						label={ __(
							'MCP server URL (Streamable HTTP)',
							'viagent'
						) }
						value={ settings.endpoint }
						help={ __(
							'Apps authenticate with a connection key (Authorization: Bearer …), or with a WordPress Application Password.',
							'viagent'
						) }
					/>
				</div>
			</Group>

			<Group
				title={ __( 'Integrations', 'viagent' ) }
				description={ __(
					'Extra tools appear automatically when these plugins are active. Manage them under Tools.',
					'viagent'
				) }
			>
				<ul className="viagent-integrations">
					{ ( state?.integrations || [] ).map( ( item ) => (
						<li
							key={ item.slug }
							className={ item.active ? 'is-active' : '' }
						>
							<span>{ item.name }</span>
							<span>
								{ item.active
									? __( 'Active', 'viagent' )
									: __( 'Not active', 'viagent' ) }
							</span>
						</li>
					) ) }
				</ul>
			</Group>

			<Group
				title={ __( 'Advanced', 'viagent' ) }
				description={ __(
					'Most sites can leave these off.',
					'viagent'
				) }
			>
				<div className="viagent-option">
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'Compact tool list for all apps',
							'viagent'
						) }
						help={ __(
							'Shows AI apps 3 tools that look up the others, instead of the full list. Useful for apps or small models that struggle with many tools. Apps with a known tool limit, like Cursor, use this automatically when needed.',
							'viagent'
						) }
						checked={ Boolean( state?.compact_mode ) }
						disabled={ ! state }
						onChange={ ( value ) =>
							save( { compact_mode: value } )
						}
					/>
				</div>
				<div className="viagent-option">
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'Delete all Viagent data when the plugin is deleted',
							'viagent'
						) }
						help={ __(
							'Removes connections, activity history and settings when you delete the plugin from the Plugins screen. Deactivating the plugin never deletes anything.',
							'viagent'
						) }
						checked={ Boolean( state?.delete_data ) }
						disabled={ ! state }
						onChange={ ( value ) => save( { delete_data: value } ) }
					/>
				</div>
			</Group>
		</>
	);
}
