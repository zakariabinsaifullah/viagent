/**
 * Connect wizard: pick an app → choose what it may do → follow tailored steps.
 */
import {
	Button,
	Card,
	CardBody,
	Modal,
	Notice,
	Spinner,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { useCallback, useEffect, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { arrowLeft, check, external } from '@wordpress/icons';

import { api } from '../api';
import {
	Badge,
	ClientMark,
	CodeBlock,
	CopyButton,
	CopyField,
} from '../components';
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
			'Can look at your posts, pages, media and comments. Cannot change anything.',
			'viagent'
		),
		example: __( '“Summarize my latest posts”', 'viagent' ),
	},
	{
		id: 'content',
		title: __( 'Write content', 'viagent' ),
		description: __(
			'Can write and edit posts and pages, upload images, and manage categories and comments.',
			'viagent'
		),
		example: __( '“Draft a blog post about our spring sale”', 'viagent' ),
		recommended: true,
	},
	{
		id: 'admin',
		title: __( 'Store manager', 'viagent' ),
		description: __(
			'Everything above plus WooCommerce orders, coupons and store reports.',
			'viagent'
		),
		example: __( '“Which orders still need to be shipped?”', 'viagent' ),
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

function stepClass( index, step ) {
	if ( index + 1 === step ) {
		return 'is-current';
	}
	return index + 1 < step ? 'is-done' : '';
}

function Steps( { step } ) {
	const labels = [
		__( 'Choose your AI app', 'viagent' ),
		__( 'Choose what it can do', 'viagent' ),
		__( 'Connect', 'viagent' ),
	];
	return (
		<ol className="viagent-steps">
			{ labels.map( ( label, index ) => (
				<li key={ label } className={ stepClass( index, step ) }>
					<span className="viagent-steps__number">{ index + 1 }</span>
					{ label }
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

function ClientStatus( { status } ) {
	if ( ! status ) {
		return null;
	}
	return status.status === 'connected' ? (
		<span className="viagent-client__status is-connected">
			{ __( 'Connected', 'viagent' ) }
		</span>
	) : (
		<span className="viagent-client__status is-waiting">
			{ __( 'Set up · not connected yet', 'viagent' ) }
		</span>
	);
}

function ChooseClient( { onSelect, statuses, onHelp } ) {
	const waiting = settings.clients.filter(
		( client ) => statuses[ client.slug ]?.status === 'waiting'
	);

	return (
		<div className="viagent-client-groups">
			{ waiting.map( ( client ) => (
				<Notice
					key={ client.slug }
					status="warning"
					isDismissible={ false }
					className="viagent-waiting-notice"
					actions={ [
						{
							label: __( 'Show me how to finish', 'viagent' ),
							onClick: () => onHelp( client ),
							variant: 'primary',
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

			{ GROUPS.map( ( group ) => {
				const clients = settings.clients.filter(
					( client ) => client.group === group.id
				);
				if ( ! clients.length ) {
					return null;
				}
				return (
					<section key={ group.id }>
						<h3 className="viagent-group-title">{ group.label }</h3>
						<div className="viagent-client-grid">
							{ clients.map( ( client ) => {
								const soon =
									client.auth === 'oauth' && ! settings.oauth;
								let badge = null;
								if ( soon ) {
									badge = (
										<Badge>
											{ __( 'Coming soon', 'viagent' ) }
										</Badge>
									);
								} else if ( client.auth === 'oauth' ) {
									badge = (
										<Badge tone="success">
											{ __( 'Sign in', 'viagent' ) }
										</Badge>
									);
								} else if ( client.deeplink ) {
									badge = (
										<Badge tone="success">
											{ __( 'One-click', 'viagent' ) }
										</Badge>
									);
								}
								return (
									<button
										key={ client.slug }
										type="button"
										className={ `viagent-client ${
											statuses[ client.slug ]
												? `has-${ statuses[ client.slug ].status }`
												: ''
										}` }
										disabled={ soon }
										onClick={ () => onSelect( client ) }
									>
										<span className="viagent-client__top">
											<ClientMark client={ client } />
											{ badge }
										</span>
										<strong className="viagent-client__name">
											{ client.name }
										</strong>
										<span className="viagent-client__tagline">
											{ client.tagline }
										</span>
										<span className="viagent-client__footer">
											<ClientStatus
												status={
													statuses[ client.slug ]
												}
											/>
											<span
												className="viagent-client__arrow"
												aria-hidden="true"
											>
												→
											</span>
										</span>
									</button>
								);
							} ) }
						</div>
					</section>
				);
			} ) }
		</div>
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
 * A numbered step section.
 *
 * @param {Object}  props
 * @param {number}  props.number   Step number.
 * @param {string}  props.title    Title.
 * @param {Element} props.children Content.
 */
function Section( { number, title, children } ) {
	return (
		<section className="viagent-section">
			<h3 className="viagent-section__title">
				<span className="viagent-section__number">{ number }</span>
				{ title }
			</h3>
			<div className="viagent-section__body">{ children }</div>
		</section>
	);
}

/**
 * "Check it's connected" + "Send your first message" steps.
 *
 * @param {Object}  props
 * @param {Object}  props.client  Catalog entry.
 * @param {number}  props.start   Number of the first section.
 * @param {boolean} props.inModal Shown in the help dialog (no live status).
 */
function FinishSteps( { client, start, inModal = false } ) {
	const prompt = firstPrompt( client );
	return (
		<>
			{ client.verify && (
				<Section
					number={ start }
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
				number={ client.verify ? start + 1 : start }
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
								'The first time, your AI asks for permission to use your site’s tools — choose “Allow”. The box below turns green as soon as it connects.',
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
		<Modal
			title={ sprintf(
				/* translators: %s: app name */
				__( 'Finish connecting %s', 'viagent' ),
				client.name
			) }
			onRequestClose={ onClose }
			className="viagent-help-modal"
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
				<FinishSteps client={ client } start={ 1 } inModal />
				<p className="viagent-muted">
					{ __(
						'Still not working? Create a fresh connection and follow the steps again — the old one can be revoked under Connections.',
						'viagent'
					) }
				</p>
				<div className="viagent-actions">
					<Button variant="tertiary" onClick={ onClose }>
						{ __( 'Close', 'viagent' ) }
					</Button>
					<Button variant="secondary" onClick={ onRedo }>
						{ __( 'Set it up again', 'viagent' ) }
					</Button>
				</div>
			</div>
		</Modal>
	);
}

function ChooseAccess( { client, onBack, onCreated } ) {
	const [ level, setLevel ] = useState( 'content' );
	const [ draftOnly, setDraftOnly ] = useState( true );
	const [ name, setName ] = useState( client.name );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( null );

	const selectLevel = ( id ) => {
		setLevel( id );
		setDraftOnly( id !== 'admin' );
	};

	const create = async () => {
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
		<div className="viagent-access">
			<div
				className="viagent-access__cards"
				role="group"
				aria-label={ __( 'Access level', 'viagent' ) }
			>
				{ ACCESS.filter(
					( option ) => ! option.store || settings.store
				).map( ( option ) => (
					<button
						key={ option.id }
						type="button"
						aria-pressed={ level === option.id }
						className={ `viagent-access-card ${
							level === option.id ? 'is-selected' : ''
						}` }
						onClick={ () => selectLevel( option.id ) }
					>
						<span className="viagent-access-card__title">
							{ option.title }
							{ option.recommended && (
								<Badge tone="success">
									{ __( 'Recommended', 'viagent' ) }
								</Badge>
							) }
						</span>
						<span className="viagent-access-card__description">
							{ option.description }
						</span>
						<span className="viagent-access-card__example">
							{ option.example }
						</span>
					</button>
				) ) }
			</div>

			{ level !== 'read' && (
				<Card className="viagent-access__options">
					<CardBody>
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __( 'Drafts only (safest)', 'viagent' ) }
							help={
								draftOnly
									? __(
											'The AI can create and edit drafts, but cannot publish, delete, or change anything visitors already see. You review and publish.',
											'viagent'
										)
									: __(
											'The AI can publish and delete directly. Deleted items go to the trash, and you can undo changes from the Activity screen.',
											'viagent'
										)
							}
							checked={ draftOnly }
							onChange={ setDraftOnly }
						/>
					</CardBody>
				</Card>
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

			<p className="viagent-muted">
				{ sprintf(
					/* translators: %s: user display name */
					__(
						'The AI will act as you (%s) with at most Editor-level access, even if you are an administrator. It can never manage plugins, themes, users or settings.',
						'viagent'
					),
					settings.user
				) }
			</p>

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
					isBusy={ busy }
					disabled={ busy }
					onClick={ create }
				>
					{ __( 'Create connection', 'viagent' ) }
				</Button>
			</div>
		</div>
	);
}

/**
 * Polls until the app has connected, then celebrates.
 *
 * @param {Object}                 props
 * @param {() => Promise<boolean>} props.isConnected Async check.
 * @param {() => void}             props.onDone      Done handler.
 * @param {() => void}             props.onAnother   "Connect another app" handler.
 */
function WaitForConnection( { isConnected, onDone, onAnother } ) {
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

	if ( ! connected ) {
		return (
			<div className="viagent-waiting">
				<Spinner />
				<div>
					<strong>
						{ __(
							'Waiting for your AI app to connect…',
							'viagent'
						) }
					</strong>
					<p>
						{ __(
							'Finish the steps above and send the first message. This page updates by itself.',
							'viagent'
						) }
					</p>
				</div>
			</div>
		);
	}

	return (
		<div className="viagent-success">
			<span className="viagent-success__icon" aria-hidden="true">
				✓
			</span>
			<h3>
				{ __(
					'Connected! Your AI can now work on your site.',
					'viagent'
				) }
			</h3>
			<p>{ __( 'Try asking it:', 'viagent' ) }</p>
			<ul className="viagent-prompts">
				{ EXAMPLE_PROMPTS.map( ( prompt ) => (
					<li key={ prompt }>
						<span>{ prompt }</span>
						<CopyButton text={ prompt } />
					</li>
				) ) }
			</ul>
			<p className="viagent-muted">
				{ __(
					'Tip: many apps also offer ready-made tasks from your site, such as “Write a blog post” or “SEO check-up” — look in the “+” or / menu.',
					'viagent'
				) }
			</p>
			<div className="viagent-actions">
				<Button variant="secondary" onClick={ onAnother }>
					{ __( 'Connect another app', 'viagent' ) }
				</Button>
				<Button variant="primary" onClick={ onDone }>
					{ __( 'Done', 'viagent' ) }
				</Button>
			</div>
		</div>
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
		<div className="viagent-connect-steps">
			<Notice status="warning" isDismissible={ false }>
				{ __(
					'Your connection key is shown only once. It is already included below — copy it now if you need it elsewhere. Treat it like a password.',
					'viagent'
				) }
			</Notice>

			<CopyField
				label={ __( 'Connection key', 'viagent' ) }
				value={ connection.key }
				secret
			/>

			{ client.needs && (
				<Notice status="info" isDismissible={ false }>
					{ client.needs }
				</Notice>
			) }

			<Section
				number={ 1 }
				title={ sprintf(
					/* translators: %s: app name */
					__( 'Add your site to %s', 'viagent' ),
					client.name
				) }
			>
				{ link && (
					<div className="viagent-deeplink">
						<Button variant="primary" href={ link } icon={ check }>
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

			<FinishSteps client={ client } start={ 2 } />

			<WaitForConnection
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
				number={ 1 }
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

			<FinishSteps client={ client } start={ 2 } />

			<WaitForConnection
				isConnected={ isConnected }
				onDone={ onDone }
				onAnother={ onAnother }
			/>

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
	);
}

export default function Connect( { navigate } ) {
	const [ client, setClient ] = useState( null );
	const [ connection, setConnection ] = useState( null );
	const [ statuses, setStatuses ] = useState( {} );
	const [ helpFor, setHelpFor ] = useState( null );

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
			<Steps step={ step } />
			<Card>
				<CardBody className="viagent-connect__body">
					<div className="viagent-connect__title">
						{ client && <ClientMark client={ client } /> }
						<h2>{ titles[ step ] }</h2>
					</div>

					{ step === 1 && (
						<ChooseClient
							onSelect={ setClient }
							statuses={ statuses }
							onHelp={ setHelpFor }
						/>
					) }
					{ step === 2 && (
						<ChooseAccess
							client={ client }
							onBack={ reset }
							onCreated={ setConnection }
						/>
					) }
					{ step === 3 && isOAuth && (
						<OAuthSteps
							client={ client }
							onBack={ reset }
							onDone={ () => navigate( 'connections' ) }
							onAnother={ reset }
						/>
					) }
					{ step === 3 && ! isOAuth && (
						<ConnectSteps
							client={ client }
							connection={ connection }
							onDone={ () => navigate( 'connections' ) }
							onAnother={ reset }
						/>
					) }
				</CardBody>
			</Card>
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
