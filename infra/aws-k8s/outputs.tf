output "k8s_cp_instance_id" {
  value = aws_instance.k8s_cp.id
}

output "k8s_cp_public_ip" {
  value = aws_instance.k8s_cp.public_ip
}

output "k8s_cp_private_ip" {
  value = aws_instance.k8s_cp.private_ip
}

output "k8s_sg_id" {
  value = aws_security_group.k8s.id
}

output "k8s_role_arn" {
  value = aws_iam_role.k8s.arn
}

output "k8s_worker_ips" {
  value = [for w in aws_instance.k8s_workers : { name = w.tags["Name"], public_ip = w.public_ip, private_ip = w.private_ip }]
}

output "cloudfront_domain" {
  value = aws_cloudfront_distribution.roadwatch.domain_name
}

output "cloudfront_url" {
  value = "https://${aws_cloudfront_distribution.roadwatch.domain_name}"
}
