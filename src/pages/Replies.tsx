import CommentReplies from '../components/CommentReplies'
import { Card, PageHeader } from '../components/ui'

export default function Replies() {
  return (
    <>
      <PageHeader title="Réponses aux commentaires" />
      <Card>
        <CommentReplies />
      </Card>
    </>
  )
}
