/**
 * Connections: every AI app that can access the site, what it may do, and revoke.
 */
import { Button, Icon, Notice } from '@wordpress/components';
import { dateI18n, getSettings, humanTimeDiff } from '@wordpress/date';
import { useEffect, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { chevronDown, globe } from '@wordpress/icons';

import { api } from '../api';
import {
	AbilityList,
	Badge,
	ClientMark,
	ScreenHeader,
	Skeleton,
	accessSummary,
	clientFor,
	connectionKey,
	useToast,
} from '../components';
import { ConfirmDialog } from '../dialog';

const settings = window.viagentSettings;

function Connection( { connection, isOpen, onToggle, onHelp, onRevoke } ) {
	const id = `viagent-${ connectionKey( connection ) }`;
	const { formats } = getSettings();

	return (
		<li className="viagent-conn">
			<div className="viagent-conn__row">
				<button
					type="button"
					className="viagent-conn__toggle"
					aria-expanded={ isOpen }
					aria-controls={ id }
					onClick={ onToggle }
				>
					<ClientMark client={ clientFor( connection.client ) } />
					<span className="viagent-conn__name">
						<strong>{ connection.name }</strong>
						<span>{ accessSummary( connection ) }</span>
					</span>
					{ connection.last_used_at ? (
						<span className="viagent-conn__seen">
							{ sprintf(
								/* translators: %s: relative time */
								__( 'Active %s', 'viagent' ),
								humanTimeDiff( connection.last_used_at )
							) }
						</span>
					) : (
						<Badge tone="hold">
							{ __( 'Not connected yet', 'viagent' ) }
						</Badge>
					) }
					<Icon
						className="viagent-chevron"
						icon={ chevronDown }
						size={ 20 }
					/>
				</button>
				<Button
					variant="tertiary"
					isDestructive
					size="compact"
					aria-label={ sprintf(
						/* translators: %s: connection name */
						__( 'Revoke %s', 'viagent' ),
						connection.name
					) }
					onClick={ onRevoke }
				>
					{ __( 'Revoke', 'viagent' ) }
				</Button>
			</div>
			<div id={ id } hidden={ ! isOpen } className="viagent-conn__more">
				<AbilityList
					level={ connection.access_level }
					draftOnly={ connection.draft_only }
				/>
				<div>
					<dl>
						<dt>{ __( 'Access level', 'viagent' ) }</dt>
						<dd>{ settings.levels[ connection.access_level ] }</dd>
						<dt>{ __( 'Acts as', 'viagent' ) }</dt>
						<dd>{ connection.user }</dd>
						<dt>{ __( 'Signed in with', 'viagent' ) }</dt>
						<dd>
							{ connection.type === 'oauth' ? (
								__( 'WordPress account', 'viagent' )
							) : (
								<>
									{ __( 'Connection key', 'viagent' ) }{ ' ' }
									{ connection.key_prefix && (
										<code>{ connection.key_prefix }…</code>
									) }
								</>
							) }
						</dd>
						{ connection.created_at && (
							<>
								<dt>{ __( 'Added', 'viagent' ) }</dt>
								<dd>
									{ dateI18n(
										formats.date,
										connection.created_at
									) }
								</dd>
							</>
						) }
						{ connection.compact && (
							<>
								<dt>{ __( 'Tool list', 'viagent' ) }</dt>
								<dd>{ __( 'Compact', 'viagent' ) }</dd>
							</>
						) }
					</dl>
					{ ! connection.last_used_at && (
						<Button
							variant="secondary"
							size="compact"
							onClick={ onHelp }
						>
							{ __( 'Show me how to finish', 'viagent' ) }
						</Button>
					) }
				</div>
			</div>
		</li>
	);
}

export default function Connections( { navigate, openKey, onChange } ) {
	const [ connections, setConnections ] = useState( null );
	const [ error, setError ] = useState( null );
	const [ open, setOpen ] = useState( openKey );
	const [ revoking, setRevoking ] = useState( null );
	const toast = useToast();

	const load = () =>
		api
			.listConnections()
			.then( setConnections )
			.catch( ( e ) => setError( e.message ) );

	useEffect( () => {
		load();
	}, [] );

	const revoke = async () => {
		await ( revoking.type === 'oauth'
			? api.revokeGrant( revoking.id )
			: api.revokeConnection( revoking.id ) );
		toast(
			sprintf(
				/* translators: %s: connection name */
				__( '%s no longer has access.', 'viagent' ),
				revoking.name
			)
		);
		load();
		onChange();
	};

	return (
		<>
			<ScreenHeader
				title={ __( 'Connections', 'viagent' ) }
				description={ __(
					'AI apps that can access your site. Revoke one and it’s disconnected immediately.',
					'viagent'
				) }
			/>

			{ error && (
				<Notice status="error" onRemove={ () => setError( null ) }>
					{ error }
				</Notice>
			) }

			<section className="viagent-panel">
				{ connections === null && ! error && <Skeleton /> }

				{ connections?.length === 0 && (
					<div className="viagent-empty">
						<h3>{ __( 'No AI apps connected yet', 'viagent' ) }</h3>
						<p>
							{ __(
								'Connect Claude, ChatGPT, Cursor or another AI app in about a minute.',
								'viagent'
							) }
						</p>
						<Button
							variant="secondary"
							onClick={ () => navigate( 'connect' ) }
						>
							{ __( 'Choose an app', 'viagent' ) }
						</Button>
					</div>
				) }

				{ connections?.length > 0 && (
					<ul className="viagent-conns">
						{ connections.map( ( connection ) => {
							const key = connectionKey( connection );
							return (
								<Connection
									key={ key }
									connection={ connection }
									isOpen={ open === key }
									onToggle={ () =>
										setOpen( open === key ? null : key )
									}
									onHelp={ () =>
										navigate( 'connect', connection.client )
									}
									onRevoke={ () => setRevoking( connection ) }
								/>
							);
						} ) }
					</ul>
				) }
			</section>

			{ revoking && (
				<ConfirmDialog
					title={ sprintf(
						/* translators: %s: connection name */
						__( 'Revoke %s?', 'viagent' ),
						revoking.name
					) }
					confirmLabel={ __( 'Revoke access', 'viagent' ) }
					isDestructive
					onConfirm={ revoke }
					onClose={ () => setRevoking( null ) }
				>
					{ /* The wire snaps when the button is pointed at (CSS). */ }
					<div className="viagent-cut" aria-hidden="true">
						<ClientMark client={ clientFor( revoking.client ) } />
						<span
							className={ revoking.last_used_at ? 'is-live' : '' }
						/>
						<span
							className={ revoking.last_used_at ? 'is-live' : '' }
						/>
						<Icon icon={ globe } size={ 24 } />
					</div>
					<p>
						{ __(
							'It loses access to your site immediately. Everything it made stays, and you can connect it again later.',
							'viagent'
						) }
					</p>
				</ConfirmDialog>
			) }
		</>
	);
}
