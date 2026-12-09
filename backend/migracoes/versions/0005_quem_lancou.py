"""quem lançou cada transação

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-09 11:00:00

Numa empresa, cada membro vê quem fez cada lançamento. O que já existia fica sem autor.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0005'
down_revision: Union[str, Sequence[str], None] = '0004'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

FK = 'fk_transacoes_criado_por_id_usuarios'


def upgrade() -> None:
    # Em lote: o SQLite não cria chave estrangeira com ALTER TABLE, então recria a tabela
    with op.batch_alter_table('transacoes') as lote:
        lote.add_column(sa.Column('criado_por_id', sa.Integer(), nullable=True))
        lote.create_foreign_key(FK, 'usuarios', ['criado_por_id'], ['id'], ondelete='SET NULL')


def downgrade() -> None:
    with op.batch_alter_table('transacoes') as lote:
        lote.drop_constraint(FK, type_='foreignkey')
        lote.drop_column('criado_por_id')
