/**
 * Connect wizard: pick an app → choose what it may do → follow tailored steps.
 */
import {
	Button,
	Icon,
	Notice,
	SearchControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { useCallback, useEffect, useId, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { arrowLeft, chevronRight, external, globe } from '@wordpress/icons';

import { api } from '../api';
import {
	AbilityList,
	ClientMark,
	CodeBlock,
	CopyButton,
	CopyField,
} from '../components';
import { Dialog } from '../dialog';
import { deeplink, fillTemplate } from '../snippets';

const settings = window.viagentSettings;

const GROUPS = [
	{ id: 'app', label: __( 'Chat apps', 'viagent' ) },
	{ id: 'editor', label: __( 'Code editors', 'viagent' ) },
	{ id: 'cli', label: __( 'Terminal agents', 'viagent' ) },
	{ id: 'other', label: __( 'Something else', 'viagent' ) },
];

const ACCESS = [
	{
		id: 'read',
		title: __( 'Read only', 'viagent' ),
		description: __(
			'For questions, like “Summarize my latest posts”.',
			'viagent'
		),
	},
	{
		id: 'content',
		title: __( 'Write content', 'viagent' ),
		description: __(
			'For writing, like “Draft a blog post about our spring sale”. Right for most people.',
			'viagent'
		),
	},
	{
		id: 'admin',
		title: __( 'Store manager', 'viagent' ),
		description: __(
			'For your shop too, like “Which orders still need to be shipped?”',
			'viagent'
		),
		store: true,
	},
];

const EXAMPLE_PROMPTS = [
	__(
		'What is my WordPress site about? Give me a quick overview.',
		'viagent'
	),
	__(
		'Write a 600-word blog post about why our customers love us and save it as a draft.',
		'viagent'
	),
	__( 'Find my posts that have no featured image.', 'viagent' ),
];

/**
 * Where you are in the wizard. Finished steps link back while nothing was created.
 *
 * @param {Object}            props
 * @param {string[]}          props.labels  Step labels.
 * @param {number}            props.current Index of the current step.
 * @param {(() => void)|null} props.onStart Go back to the first step.
 */
function Steps( { labels, current, onStart } ) {
	return (
		<ol className="viagent-steps">
			{ labels.map( ( label, index ) => (
				<li
					key={ label }
					aria-current={ index === current ? 'step' : undefined }
					className={ index < current ? 'is-done' : '' }
				>
					{ index === 0 && current > 0 && onStart ? (
						<button type="button" onClick={ onStart }>
							{ label }
						</button>
					) : (
						label
					) }
				</li>
			) ) }
		</ol>
	);
}

/**
 * Connection status per catalog slug: "connected" once an app has made a
 * request, "waiting" when it was set up but never connected.
 *
 * @param {Object[]} connections Connections from the API.
 * @return {Object} Map of slug → { status, connection }.
 */
function statusByClient( connections ) {
	const map = {};
	( connections || [] ).forEach( ( connection ) => {
		const status = connection.last_used_at ? 'connected' : 'waiting';
		const current = map[ connection.client ];
		if (
			! current ||
			( status === 'connected' && current.status !== 'connected' )
		) {
			map[ connection.client ] = { status, connection };
		}
	} );
	return map;
}

function clientHint( client, status, soon ) {
	if ( status === 'connected' ) {
		return __( 'Connected', 'viagent' );
	}
	if ( status === 'waiting' ) {
		return __( 'Not connected yet', 'viagent' );
	}
	if ( soon ) {
		return __( 'Coming soon', 'viagent' );
	}
	return client.deeplink ? __( 'One click', 'viagent' ) : null;
}

function ChooseClient( { onSelect, statuses, onHelp } ) {
	const [ search, setSearch ] = useState( '' );
	const needle = search.trim().toLowerCase();
	const waiting = settings.clients.filter(
		( client ) => statuses[ client.slug ]?.status === 'waiting'
	);
	const groups = GROUPS.map( ( group ) => ( {
		...group,
		clients: settings.clients.filter(
			( client ) =>
				client.group === group.id &&
				// "Other app" always stays, as the way out when nothing matches.
				( group.id === 'other' ||
					`${ client.name } ${ client.tagline }`
						.toLowerCase()
						.includes( needle ) )
		),
	} ) ).filter( ( group ) => group.clients.length );

	return (
		<>
			{ waiting.map( ( client ) => (
				<Notice
					key={ client.slug }
					status="warning"
					isDismissible={ false }
					actions={ [
						{
							label: __( 'Show me how to finish', 'viagent' ),
							onClick: () => onHelp( client ),
							variant: 'secondary',
						},
					] }
				>
					{ sprintf(
						/* translators: %s: app name */
						__(
							'%s is set up but hasn’t connected to your site yet.',
							'viagent'
						),
						client.name
					) }
				</Notice>
			) ) }

			<SearchControl
				__nextHasNoMarginBottom
				className="viagent-client-search"
				label={ __( 'Find your app', 'viagent' ) }
				placeholder={ __( 'Find your app', 'viagent' ) }
				value={ search }
				onChange={ setSearch }
			/>

			{ groups.map( ( group ) => (
				<section key={ group.id } className="viagent-client-group">
					<h3>{ group.label }</h3>
					<ul>
						{ group.clients.map( ( client ) => {
							const soon =
								client.auth === 'oauth' && ! settings.oauth;
							const status = statuses[ client.slug ]?.status;
							const hint = clientHint( client, status, soon );
							return (
								<li key={ client.slug }>
									<button
										type="button"
										className="viagent-client"
										disabled={ soon }
										onClick={ () => onSelect( client ) }
									>
										<ClientMark client={ client } />
										<span className="viagent-client__text">
											<strong>{ client.name }</strong>
											<span>{ client.tagline }</span>
										</span>
										{ hint && (
											<span
												className={ `viagent-client__hint is-${ status }` }
											>
												{ hint }
											</span>
										) }
										<Icon
											icon={ chevronRight }
											size={ 20 }
										/>
									</button>
								</li>
							);
						} ) }
					</ul>
				</section>
			) ) }
		</>
	);
}

/**
 * First message to send, naming the tools so the AI uses them.
 *
 * @param {Object} client Catalog entry.
 * @return {string} Prompt.
 */
function firstPrompt( client ) {
	const source =
		client.auth === 'oauth'
			? sprintf(
					/* translators: %s: site name */
					__( 'my “%s” connector', 'viagent' ),
					settings.siteName
				)
			: sprintf(
					/* translators: %s: server name */
					__( 'the “%s” tools', 'viagent' ),
					settings.serverName
				);
	return sprintf(
		/* translators: %s: connector or tools name */
		__(
			'Use %s to look at my WordPress site and give me a short overview: the site name, how many posts and pages it has, and which theme it uses.',
			'viagent'
		),
		source
	);
}

/**
 * One instruction in the setup sequence, numbered by CSS.
 *
 * @param {Object}  props
 * @param {string}  props.title    Title.
 * @param {Element} props.children Content.
 */
function Section( { title, children } ) {
	return (
		<section className="viagent-section">
			<h3>{ title }</h3>
			<div className="viagent-section__body">{ children }</div>
		</section>
	);
}

/**
 * "Check it's connected" + "Send your first message" steps.
 *
 * @param {Object}  props
 * @param {Object}  props.client  Catalog entry.
 * @param {boolean} props.inModal Shown in the help dialog (no live status).
 */
function FinishSteps( { client, inModal = false } ) {
	const prompt = firstPrompt( client );
	return (
		<>
			{ client.verify && (
				<Section
					title={ sprintf(
						/* translators: %s: app name */
						__( 'Check that %s can see your site', 'viagent' ),
						client.name
					) }
				>
					<p>{ client.verify }</p>
				</Section>
			) }
			<Section
				title={ sprintf(
					/* translators: %s: app name */
					__( 'Send this first message in %s', 'viagent' ),
					client.name
				) }
			>
				<div className="viagent-first-prompt">
					<p>{ prompt }</p>
					<CopyButton
						text={ prompt }
						label={ __( 'Copy message', 'viagent' ) }
					/>
				</div>
				<p className="viagent-muted">
					{ inModal
						? __(
								'The first time, your AI asks for permission to use your site’s tools — choose “Allow”. Then come back here: the app will show as Connected.',
								'viagent'
							)
						: __(
								'The first time, your AI asks for permission to use your site’s tools — choose “Allow”. This page shows it as soon as your app connects.',
								'viagent'
							) }
				</p>
			</Section>
		</>
	);
}

/**
 * Help for an app that was set up but never connected (key not shown again).
 *
 * @param {Object}     props
 * @param {Object}     props.client  Catalog entry.
 * @param {() => void} props.onClose Close handler.
 * @param {() => void} props.onRedo  Start a fresh setup.
 */
function HelpModal( { client, onClose, onRedo } ) {
	const bridge = ( client.template || '' ).includes( 'mcp-remote' );
	return (
		<Dialog
			title={ sprintf(
				/* translators: %s: app name */
				__( 'Finish connecting %s', 'viagent' ),
				client.name
			) }
			icon={ <ClientMark client={ client } /> }
			size="medium"
			onClose={ onClose }
			footer={
				<>
					<p className="viagent-muted">
						{ __(
							'Still not working? Start over, then revoke the old one under Connections.',
							'viagent'
						) }
					</p>
					<Button
						__next40pxDefaultSize
						variant="tertiary"
						onClick={ onRedo }
					>
						{ __( 'Set it up again', 'viagent' ) }
					</Button>
					<Button
						__next40pxDefaultSize
						variant="primary"
						onClick={ onClose }
					>
						{ __( 'Got it', 'viagent' ) }
					</Button>
				</>
			}
		>
			<div className="viagent-connect-steps">
				{ settings.isLocal && bridge && (
					<Notice status="warning" isDismissible={ false }>
						{ __(
							'This site runs on your computer and uses a development security certificate. Make sure the "env" section of your configuration also contains this line, then restart the app:',
							'viagent'
						) }
						<code className="viagent-inline-code">
							&quot;NODE_TLS_REJECT_UNAUTHORIZED&quot;:
							&quot;0&quot;
						</code>
					</Notice>
				) }
				<FinishSteps client={ client } inModal />
			</div>
		</Dialog>
	);
}

function ChooseAccess( { client, onBack, onCreated } ) {
	const [ level, setLevel ] = useState( 'content' );
	const [ draftOnly, setDraftOnly ] = useState( true );
	const [ name, setName ] = useState( client.name );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( null );
	const id = useId();

	const selectLevel = ( value ) => {
		setLevel( value );
		setDraftOnly( value !== 'admin' );
	};

	const create = async ( event ) => {
		event.preventDefault();
		setBusy( true );
		setError( null );
		try {
			const connection = await api.createConnection( {
				name: name || client.name,
				client: client.slug,
				access_level: level,
				draft_only: level === 'read' ? true : draftOnly,
			} );
			onCreated( connection );
		} catch ( e ) {
			setError( e.message );
			setBusy( false );
		}
	};

	return (
		<form className="viagent-split" onSubmit={ create }>
			<div className="viagent-access">
				<fieldset className="viagent-choices">
					<legend className="screen-reader-text">
						{ __( 'Access level', 'viagent' ) }
					</legend>
					{ ACCESS.filter(
						( option ) => ! option.store || settings.store
					).map( ( option ) => (
						// eslint-disable-next-line jsx-a11y/label-has-associated-control -- the text is nested deeper than the rule looks.
						<label key={ option.id } htmlFor={ id + option.id }>
							<input
								type="radio"
								id={ id + option.id }
								name={ id }
								checked={ level === option.id }
								onChange={ () => selectLevel( option.id ) }
							/>
							<span>
								<strong>{ option.title }</strong>
								<span>{ option.description }</span>
							</span>
						</label>
					) ) }
				</fieldset>

				{ level !== 'read' && (
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'Drafts only (safest)', 'viagent' ) }
						help={
							draftOnly
								? __(
										'The AI prepares drafts. You review and publish them.',
										'viagent'
									)
								: __(
										'The AI can change what visitors see. Deleted posts go to the trash, and you can undo most changes under Activity.',
										'viagent'
									)
						}
						checked={ draftOnly }
						onChange={ setDraftOnly }
					/>
				) }

				<TextControl
					__next40pxDefaultSize
					__nextHasNoMarginBottom
					label={ __( 'Connection name', 'viagent' ) }
					help={ __(
						'Helps you recognise it later, e.g. “Claude on my laptop”.',
						'viagent'
					) }
					value={ name }
					onChange={ setName }
				/>

				{ error && (
					<Notice status="error" isDismissible={ false }>
						{ error }
					</Notice>
				) }

				<div className="viagent-actions">
					<Button
						variant="tertiary"
						icon={ arrowLeft }
						onClick={ onBack }
					>
						{ __( 'Back', 'viagent' ) }
					</Button>
					<Button
						variant="primary"
						type="submit"
						isBusy={ busy }
						disabled={ busy }
					>
						{ __( 'Create connection', 'viagent' ) }
					</Button>
				</div>
			</div>

			<aside className="viagent-aside" aria-live="polite">
				<h3>
					{ sprintf(
						/* translators: %s: app name */
						__( 'What %s can do', 'viagent' ),
						client.name
					) }
				</h3>
				<AbilityList level={ level } draftOnly={ draftOnly } />
				<p className="viagent-muted">
					{ sprintf(
						/* translators: %s: user display name */
						__(
							'It acts as you (%s), with Editor-level access at most, even if you are an administrator.',
							'viagent'
						),
						settings.user
					) }
				</p>
			</aside>
		</form>
	);
}

/**
 * Watches for the app's first request, then suggests what to ask. Stays in
 * view next to the steps, so nothing moves while someone is copying.
 *
 * @param {Object}                 props
 * @param {Object}                 props.client      Catalog entry.
 * @param {() => Promise<boolean>} props.isConnected Async check.
 * @param {() => void}             props.onDone      Done handler.
 * @param {() => void}             props.onAnother   "Connect another app" handler.
 */
function WaitForConnection( { client, isConnected, onDone, onAnother } ) {
	const [ connected, setConnected ] = useState( false );

	useEffect( () => {
		if ( connected ) {
			return;
		}
		const timer = setInterval( async () => {
			try {
				if ( await isConnected() ) {
					setConnected( true );
				}
			} catch {
				// Keep waiting; the connection may have been revoked elsewhere.
			}
		}, 3000 );
		return () => clearInterval( timer );
	}, [ connected, isConnected ] );

	return (
		<aside
			className={ `viagent-aside viagent-link ${
				connected ? 'is-connected' : ''
			}` }
		>
			<div className="viagent-link__line" aria-hidden="true">
				<ClientMark client={ client } />
				<span className="viagent-link__wire" />
				<Icon icon={ globe } size={ 24 } />
			</div>
			<div role="status">
				<h3>
					{ connected
						? sprintf(
								/* translators: %s: app name */
								__( '%s is connected', 'viagent' ),
								client.name
							)
						: sprintf(
								/* translators: %s: app name */
								__( 'Waiting for %s…', 'viagent' ),
								client.name
							) }
				</h3>
				<p className="viagent-muted">
					{ connected
						? __(
								'It can now work on your site. Try asking:',
								'viagent'
							)
						: __(
								'Follow the steps and send the first message. This updates by itself.',
								'viagent'
							) }
				</p>
			</div>
			{ connected && (
				<>
					<ul className="viagent-link__prompts">
						{ EXAMPLE_PROMPTS.map( ( prompt ) => (
							<li key={ prompt }>
								<span>{ prompt }</span>
								<CopyButton text={ prompt } variant="link" />
							</li>
						) ) }
					</ul>
					<div className="viagent-actions">
						<Button variant="primary" onClick={ onDone }>
							{ __( 'Done', 'viagent' ) }
						</Button>
						<Button variant="tertiary" onClick={ onAnother }>
							{ __( 'Connect another', 'viagent' ) }
						</Button>
					</div>
				</>
			) }
		</aside>
	);
}

function ConnectSteps( { client, connection, onDone, onAnother } ) {
	const isConnected = useCallback(
		async () =>
			Boolean(
				( await api.getConnection( connection.id ) ).last_used_at
			),
		[ connection.id ]
	);
	const bridge = ( client.template || '' ).includes( 'mcp-remote' );
	const values = {
		url: settings.endpoint,
		key: connection.key,
		name: settings.serverName,
		// Node.js does not trust local development certificates.
		localEnv:
			settings.isLocal && bridge
				? ',\n        "NODE_TLS_REJECT_UNAUTHORIZED": "0"'
				: '',
	};
	const snippet = fillTemplate( client.template, values );
	const link = client.deeplink ? deeplink( client.deeplink, values ) : null;
	const formatLabel = {
		command: __( 'Command', 'viagent' ),
		json: 'JSON',
		toml: 'TOML',
	}[ client.format ];

	return (
		<div className="viagent-split">
			<div className="viagent-connect-steps">
				{ client.needs && (
					<Notice status="info" isDismissible={ false }>
						{ client.needs }
					</Notice>
				) }

				<Section
					title={ sprintf(
						/* translators: %s: app name */
						__( 'Add your site to %s', 'viagent' ),
						client.name
					) }
				>
					{ link && (
						<div className="viagent-deeplink">
							<Button variant="primary" href={ link }>
								{ sprintf(
									/* translators: %s: app name */
									__( 'Add to %s', 'viagent' ),
									client.name
								) }
							</Button>
							<span className="viagent-muted">
								{ __(
									'Opens the app and asks you to confirm.',
									'viagent'
								) }
							</span>
						</div>
					) }

					<ol className="viagent-instructions">
						{ client.steps.map( ( step ) => (
							<li key={ step }>{ step }</li>
						) ) }
					</ol>

					<CodeBlock
						code={ snippet }
						caption={
							client.file
								? `${ formatLabel } · ${ client.file }`
								: formatLabel
						}
					/>

					<p className="viagent-once">
						{ __(
							'This includes your connection key, which is shown only once. Treat it like a password.',
							'viagent'
						) }
					</p>

					<details className="viagent-details">
						<summary>
							{ __( 'Manual setup details', 'viagent' ) }
						</summary>
						<CopyField
							label={ __(
								'Server URL (Streamable HTTP)',
								'viagent'
							) }
							value={ settings.endpoint }
						/>
						<CopyField
							label={ __( 'Connection key', 'viagent' ) }
							value={ connection.key }
						/>
						<CopyField
							label={ __( 'Header', 'viagent' ) }
							value={ `Authorization: Bearer ${ connection.key }` }
						/>
						<p className="viagent-muted">
							{ __(
								'If your server strips the Authorization header, send the key as “X-VIAGENT-Key” instead.',
								'viagent'
							) }
						</p>
						{ client.docs && (
							<Button
								variant="link"
								href={ client.docs }
								target="_blank"
								icon={ external }
								iconPosition="right"
							>
								{ sprintf(
									/* translators: %s: app name */
									__( '%s MCP documentation', 'viagent' ),
									client.name
								) }
							</Button>
						) }
					</details>
					{ settings.isLocal && bridge && (
						<p className="viagent-muted">
							{ __(
								'Because this site runs on your computer, the configuration includes a line that lets the bridge accept its local security certificate. Live sites don’t need it.',
								'viagent'
							) }
						</p>
					) }
					{ settings.isLocal && client.local_tip && (
						<Notice status="info" isDismissible={ false }>
							{ client.local_tip }
						</Notice>
					) }
				</Section>

				<FinishSteps client={ client } />
			</div>
			<WaitForConnection
				client={ client }
				isConnected={ isConnected }
				onDone={ onDone }
				onAnother={ onAnother }
			/>
		</div>
	);
}

function OAuthSteps( { client, onBack, onDone, onAnother } ) {
	// Allow for a little clock difference between browser and server.
	const [ startedAt ] = useState( () =>
		new Date( Date.now() - 30000 ).toISOString()
	);

	// Connected once a new sign-in (OAuth grant) appears after this screen opened.
	const isConnected = useCallback(
		async () =>
			( await api.listConnections() ).some(
				( item ) =>
					item.type === 'oauth' &&
					item.created_at &&
					item.created_at >= startedAt.slice( 0, 19 )
			),
		[ startedAt ]
	);

	return (
		<div className="viagent-split">
			<div className="viagent-connect-steps">
				{ settings.isLocal && (
					<Notice status="warning" isDismissible={ false }>
						{ sprintf(
							/* translators: %s: app name */
							__(
								'This site runs on your computer, so %s (which runs in the cloud) cannot reach it. Publish the site or use a Studio preview or tunnel first — or connect an app on this computer instead, such as Claude Code, Claude Desktop or Cursor.',
								'viagent'
							),
							client.name
						) }
					</Notice>
				) }

				<Section
					title={ sprintf(
						/* translators: %s: app name */
						__( 'Add your site to %s', 'viagent' ),
						client.name
					) }
				>
					<CopyField
						label={ __( 'Your connector URL', 'viagent' ) }
						value={ settings.endpoint }
					/>

					<ol className="viagent-instructions">
						{ client.steps.map( ( step ) => (
							<li key={ step }>{ step }</li>
						) ) }
					</ol>

					<p className="viagent-muted">
						{ __(
							'No key needed: you’ll sign in to WordPress and choose what the app may do. You can disconnect it any time.',
							'viagent'
						) }
					</p>

					{ client.needs && (
						<Notice status="info" isDismissible={ false }>
							{ client.needs }
						</Notice>
					) }
					{ client.docs && (
						<Button
							variant="link"
							href={ client.docs }
							target="_blank"
							icon={ external }
							iconPosition="right"
						>
							{ sprintf(
								/* translators: %s: app name */
								__( '%s’s official setup guide', 'viagent' ),
								client.name
							) }
						</Button>
					) }
				</Section>

				<FinishSteps client={ client } />

				<div className="viagent-actions">
					<Button
						variant="tertiary"
						icon={ arrowLeft }
						onClick={ onBack }
					>
						{ __( 'Back', 'viagent' ) }
					</Button>
				</div>
			</div>
			<WaitForConnection
				client={ client }
				isConnected={ isConnected }
				onDone={ onDone }
				onAnother={ onAnother }
			/>
		</div>
	);
}

export default function Connect( { navigate, helpSlug } ) {
	const [ client, setClient ] = useState( null );
	const [ connection, setConnection ] = useState( null );
	const [ statuses, setStatuses ] = useState( {} );
	const [ helpFor, setHelpFor ] = useState(
		() =>
			settings.clients.find( ( item ) => item.slug === helpSlug ) || null
	);

	useEffect( () => {
		if ( ! client ) {
			api.listConnections()
				.then( ( list ) => setStatuses( statusByClient( list ) ) )
				.catch( () => {} );
		}
	}, [ client ] );

	const isOAuth = client?.auth === 'oauth';
	let step = 1;
	if ( client ) {
		step = connection || isOAuth ? 3 : 2;
	}

	const reset = () => {
		setClient( null );
		setConnection( null );
	};

	const labels = [
		__( 'Choose your app', 'viagent' ),
		// Apps that sign in ask for permissions on the WordPress sign-in screen.
		! isOAuth && __( 'Choose what it can do', 'viagent' ),
		__( 'Connect', 'viagent' ),
	].filter( Boolean );

	const titles = {
		1: __( 'Which AI app do you want to connect?', 'viagent' ),
		2: sprintf(
			/* translators: %s: app name */
			__( 'What should %s be allowed to do?', 'viagent' ),
			client?.name
		),
		3: sprintf(
			/* translators: %s: app name */
			__( 'Connect %s', 'viagent' ),
			client?.name
		),
	};

	return (
		<div className="viagent-connect">
			<Steps
				labels={ labels }
				current={ step === 3 ? labels.length - 1 : step - 1 }
				onStart={ connection ? null : reset }
			/>
			<h2>{ titles[ step ] }</h2>

			{ step === 1 && (
				<ChooseClient
					onSelect={ ( item ) => {
						setClient( item );
						window.scrollTo( 0, 0 );
					} }
					statuses={ statuses }
					onHelp={ setHelpFor }
				/>
			) }
			{ step === 2 && (
				<ChooseAccess
					client={ client }
					onBack={ reset }
					onCreated={ ( created ) => {
						setConnection( created );
						window.scrollTo( 0, 0 );
					} }
				/>
			) }
			{ step === 3 && isOAuth && (
				<OAuthSteps
					client={ client }
					onBack={ reset }
					onDone={ () => navigate( 'overview' ) }
					onAnother={ reset }
				/>
			) }
			{ step === 3 && ! isOAuth && (
				<ConnectSteps
					client={ client }
					connection={ connection }
					onDone={ () => navigate( 'overview' ) }
					onAnother={ reset }
				/>
			) }

			{ helpFor && (
				<HelpModal
					client={ helpFor }
					onClose={ () => setHelpFor( null ) }
					onRedo={ () => {
						setHelpFor( null );
						setClient( helpFor );
					} }
				/>
			) }
		</div>
	);
}
